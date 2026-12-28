//! One phone per lease. The private key, invite and session token live in memory only.
use super::model::{now, Interaction, IslandCompanionSnapshot};
use super::CompanionSyncTransport;
use http_body_util::{BodyExt, Full, Limited};
use hyper::{
    body::{Bytes, Incoming},
    server::conn::http1,
    service::service_fn,
    Method, Request, Response, StatusCode,
};
use hyper_util::rt::TokioIo;
use serde::Serialize;
use serde_json::json;
use sha2::{Digest, Sha256};
use std::{convert::Infallible, io, net::Ipv4Addr, sync::Arc, time::Duration};
use tokio::{
    net::TcpListener,
    sync::{mpsc, oneshot, watch},
    task::JoinSet,
    time::timeout,
};
use tokio_rustls::{
    rustls::{pki_types::PrivatePkcs8KeyDer, ServerConfig},
    TlsAcceptor,
};

type HttpReply = Response<Full<Bytes>>;
type Inbox = mpsc::Receiver<(Call, oneshot::Sender<HttpReply>)>;

pub(super) enum Call {
    Pair(String),
    Touch(String, Interaction),
    Release(String),
}

#[derive(Clone, Serialize)]
struct Feed {
    snapshot: IslandCompanionSnapshot,
    ack: u64,
    #[serde(skip)]
    token: String,
}

impl Feed {
    fn accepts(&self, token: &str) -> bool {
        !self.token.is_empty() && self.token == token
    }
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct Invite {
    pub code: String,
    pub expires_at: i64,
    #[serde(skip)]
    remaining: u8,
}

pub(super) struct Session {
    invite: Option<Invite>,
    lan: Option<Lan>,
    publisher: watch::Sender<Feed>,
}

impl Session {
    pub fn new(snapshot: IslandCompanionSnapshot) -> Self {
        Self {
            invite: None,
            lan: None,
            publisher: watch::channel(Feed {
                snapshot,
                ack: 0,
                token: String::new(),
            })
            .0,
        }
    }

    pub fn renew(&mut self) -> io::Result<()> {
        let mut random = [0; 4];
        getrandom::fill(&mut random).map_err(|_| io::Error::other("rand"))?;
        self.invite = Some(Invite {
            code: format!("{:06}", u32::from_le_bytes(random) % 1_000_000),
            expires_at: now() + 120_000,
            remaining: 5,
        });
        self.publisher.send_modify(|f| {
            f.token.clear();
            f.ack = 0;
        });
        Ok(())
    }

    // Mutations are serialized on the same task as sleep, wake and recall.
    fn handle(&mut self, call: Call, pet: &mut IslandCompanionSnapshot) -> HttpReply {
        match call {
            Call::Pair(code) => {
                let Some(offer) = &mut self.invite else {
                    return reject();
                };
                if offer.expires_at <= now() || offer.remaining == 0 || offer.code != code {
                    offer.remaining = offer.remaining.saturating_sub(1);
                    if offer.remaining == 0 || offer.expires_at <= now() {
                        self.invite = None;
                    }
                    return reject();
                }
                let mut bytes = [0; 32];
                if getrandom::fill(&mut bytes).is_err() {
                    return reject();
                }
                let token: String = bytes.iter().map(|b| format!("{b:02x}")).collect();
                self.invite = None;
                self.publisher.send_modify(|f| f.token = token.clone());
                reply(
                    StatusCode::OK,
                    json!({"token": token, "snapshot":pet, "ack":0}),
                )
            }
            Call::Release(token) => {
                if !self.publisher.borrow().accepts(&token) || self.renew().is_err() {
                    return reject();
                }
                reply(StatusCode::OK, &*self.publisher.borrow())
            }
            Call::Touch(token, event) => {
                if !self.publisher.borrow().accepts(&token) {
                    return reject();
                }
                let ack = self.publisher.borrow().ack;
                if event.sequence == ack + 1 {
                    let sequence = event.sequence;
                    pet.interact(event);
                    pet.stamp();
                    self.publisher.send_modify(|f| {
                        f.snapshot = pet.clone();
                        f.ack = sequence;
                    });
                }
                reply(StatusCode::OK, &*self.publisher.borrow())
            }
        }
    }
}

impl CompanionSyncTransport for Session {
    type Request = (Call, oneshot::Sender<HttpReply>);

    async fn open(&mut self) -> io::Result<()> {
        self.renew()?;
        self.lan.take();
        if let Some(ip) = wifi_address() {
            self.lan = Some(Lan::bind(ip, self).await?);
        }
        Ok(())
    }

    fn paired(&self) -> bool {
        !self.publisher.borrow().token.is_empty()
    }

    fn publish(&self, pet: &IslandCompanionSnapshot) {
        self.publisher.send_modify(|f| f.snapshot = pet.clone());
    }

    async fn receive(&mut self) -> io::Result<Self::Request> {
        let Some(lan) = &mut self.lan else {
            return std::future::pending().await;
        };
        lan.inbox
            .recv()
            .await
            .ok_or_else(|| io::Error::other("LAN closed"))
    }

    fn respond(&mut self, (call, reply): Self::Request, pet: &mut IslandCompanionSnapshot) {
        let _ = reply.send(self.handle(call, pet));
    }

    fn panel(&self, pet: &IslandCompanionSnapshot) -> serde_json::Value {
        json!({
            "snapshot":pet, "paired":self.paired(),
            "endpoint":self.lan.as_ref().map(|l| &l.endpoint), "invite":self.invite,
        })
    }
}

#[derive(Serialize)]
struct Endpoint {
    pub address: String,
    pub pin: String,
}

struct Lan {
    pub endpoint: Endpoint,
    pub inbox: Inbox,
    // Dropping this sender stops accept and lets existing watches finish with 401.
    _lease: oneshot::Sender<()>,
}

fn wifi_address() -> Option<Ipv4Addr> {
    if_addrs::get_if_addrs()
        .ok()?
        .into_iter()
        .filter_map(|card| {
            let std::net::IpAddr::V4(ip) = card.ip() else {
                return None;
            };
            let name = card.name.to_ascii_lowercase();
            let preferred =
                name.starts_with("en") || name.contains("wi-fi") || name.contains("wlan");
            ip.is_private().then_some((!preferred, ip))
        })
        .min_by_key(|p| p.0)
        .map(|p| p.1)
}

impl Lan {
    pub async fn bind(ip: Ipv4Addr, session: &Session) -> io::Result<Self> {
        if !(ip.is_private() || (cfg!(test) && ip.is_loopback())) {
            return Err(io::Error::other("LAN only"));
        }
        let listener = TcpListener::bind((ip, 0)).await?;
        let address = listener.local_addr()?.to_string();
        let keypair =
            rcgen::generate_simple_self_signed(vec![ip.to_string()]).map_err(io::Error::other)?;
        let cert = keypair.cert.der().clone();
        let pin = format!("{:x}", Sha256::digest(&cert));
        let key = PrivatePkcs8KeyDer::from(keypair.signing_key.serialize_der());
        let tls = ServerConfig::builder_with_provider(Arc::new(
            tokio_rustls::rustls::crypto::ring::default_provider(),
        ))
        .with_safe_default_protocol_versions()
        .map_err(io::Error::other)?
        .with_no_client_auth()
        .with_single_cert(vec![cert], key.into())
        .map_err(io::Error::other)?;
        let acceptor = TlsAcceptor::from(Arc::new(tls));
        let (tx, inbox) = mpsc::channel(16);
        let feed = session.publisher.subscribe();
        let (lease, mut closing) = oneshot::channel();
        tokio::spawn(async move {
            let mut connections = JoinSet::new();
            loop {
                tokio::select! {
                    _ = &mut closing => {
                        drop(listener);
                        let _ = timeout(Duration::from_millis(200), async {
                            while connections.join_next().await.is_some() {}
                        }).await;
                        return;
                    }
                    _ = connections.join_next(), if !connections.is_empty() => {}
                    stream = listener.accept() => {
                        let Ok((stream, peer)) = stream else { return; };
                        if connections.len() >= 12 || !matches!(peer.ip(), std::net::IpAddr::V4(addr)
                            if addr.is_private() || (cfg!(test) && addr.is_loopback())) { continue; }
                        let tls = acceptor.clone();
                        let (feed, tx) = (feed.clone(), tx.clone());
                        connections.spawn(async move {
                            let Ok(Ok(stream)) = timeout(Duration::from_secs(3), tls.accept(stream)).await else { return; };
                            let service = service_fn(move |req| {
                                let (feed, tx) = (feed.clone(), tx.clone());
                                async move { Ok::<_, Infallible>(route(req, feed, tx).await) }
                            });
                            let connection = http1::Builder::new().keep_alive(false)
                                .max_buf_size(8192).serve_connection(TokioIo::new(stream), service);
                            let _ = timeout(Duration::from_secs(26), connection).await;
                        });
                    }
                }
            }
        });
        Ok(Self {
            endpoint: Endpoint { address, pin },
            inbox,
            _lease: lease,
        })
    }
}

fn reject() -> HttpReply {
    reply(StatusCode::UNAUTHORIZED, json!({}))
}

fn reply(status: StatusCode, body: impl Serialize) -> HttpReply {
    let mut response = Response::new(Full::new(Bytes::from(
        serde_json::to_vec(&body).unwrap_or_default(),
    )));
    *response.status_mut() = status;
    response
        .headers_mut()
        .insert("content-type", "application/json".parse().unwrap());
    response
        .headers_mut()
        .insert("cache-control", "no-store".parse().unwrap());
    response
}

async fn route(
    req: Request<Incoming>,
    mut feed: watch::Receiver<Feed>,
    sender: mpsc::Sender<(Call, oneshot::Sender<HttpReply>)>,
) -> HttpReply {
    if req.headers().contains_key("origin") {
        return reject();
    }
    let header = |name: &str| {
        req.headers()
            .get(name)
            .and_then(|v| v.to_str().ok())
            .unwrap_or("")
    };
    let token = header("authorization")
        .strip_prefix("Bearer ")
        .unwrap_or("")
        .to_owned();
    let call = match (req.method(), req.uri().path()) {
        (&Method::POST, "/v1/pair") => Call::Pair(header("x-pair-code").into()),
        _ if !feed.borrow().accepts(&token) => return reject(),
        (&Method::POST, "/v1/release") => Call::Release(token),
        (&Method::GET, "/v1/snapshot") => {
            let after = header("x-after").parse::<i64>().ok();
            let current = feed.borrow_and_update().snapshot.updated_at;
            if after == Some(current) {
                let _ = timeout(Duration::from_secs(20), feed.changed()).await;
            }
            let frame = feed.borrow();
            if feed.has_changed().is_err() || !frame.accepts(&token) {
                return reject();
            }
            return reply(StatusCode::OK, &*frame);
        }
        (&Method::POST, "/v1/interaction") => {
            let Ok(body) = Limited::new(req.into_body(), 512).collect().await else {
                return reject();
            };
            let Ok(touch) = serde_json::from_slice(&body.to_bytes()) else {
                return reject();
            };
            Call::Touch(token, touch)
        }
        _ => return reject(),
    };
    let (tx, rx) = oneshot::channel();
    if sender.try_send((call, tx)).is_err() {
        return reply(StatusCode::SERVICE_UNAVAILABLE, json!({}));
    }
    rx.await.unwrap_or_else(|_| reject())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::native_plugins::island_hop::model::{today, Mood, Touch};

    #[test]
    fn invite_is_one_use_expires_and_limits_attempts() {
        let mut pet = IslandCompanionSnapshot::new(json!({}));
        let mut session = Session::new(pet.clone());
        session.renew().unwrap();
        for _ in 0..5 {
            assert_eq!(
                session.handle(Call::Pair("bad".into()), &mut pet).status(),
                401
            );
        }
        assert!(session.invite.is_none());
        session.renew().unwrap();
        session.invite.as_mut().unwrap().expires_at = 1;
        let code = session.invite.as_ref().unwrap().code.clone();
        assert_eq!(session.handle(Call::Pair(code), &mut pet).status(), 401);
        session.renew().unwrap();
        let code = session.invite.as_ref().unwrap().code.clone();
        assert_eq!(
            session.handle(Call::Pair(code.clone()), &mut pet).status(),
            200
        );
        assert_eq!(session.handle(Call::Pair(code), &mut pet).status(), 401);
        let token = session.publisher.borrow().token.clone();
        assert!(!serde_json::to_string(&*session.publisher.borrow())
            .unwrap()
            .contains(&token));
        let touch = |seq, action| {
            Call::Touch(
                token.clone(),
                Interaction {
                    sequence: seq,
                    action,
                    day: today(),
                },
            )
        };
        for seq in [2, 1, 1] {
            session.handle(touch(seq, Touch::Purr), &mut pet);
        }
        assert_eq!(pet.today_pets, 1);
        session.handle(touch(2, Touch::PlayBall), &mut pet);
        assert_eq!(pet.mood, Mood::PlayBall);
        session.renew().unwrap();
        assert_eq!(
            session.handle(touch(3, Touch::Purr), &mut pet).status(),
            401
        );
        assert_eq!(pet.today_pets, 1);
    }

    #[tokio::test]
    async fn lease_closes_socket_and_rejects_public_addresses() {
        let pet = IslandCompanionSnapshot::new(json!({}));
        let session = Session::new(pet);
        assert!(Lan::bind(Ipv4Addr::UNSPECIFIED, &session).await.is_err());
        let lan = Lan::bind(Ipv4Addr::LOCALHOST, &session).await.unwrap();
        let address = lan.endpoint.address.clone();
        assert!(tokio::net::TcpStream::connect(&address).await.is_ok());
        drop(lan);
        tokio::task::yield_now().await;
        assert!(tokio::net::TcpStream::connect(&address).await.is_err());
    }

    #[cfg(target_os = "macos")]
    #[tokio::test]
    #[ignore = "Run via ios/MomoyuIsland/check.sh with the Swift LAN client"]
    async fn phone_roundtrip() {
        let mut pet = IslandCompanionSnapshot::new(json!({}));
        pet.refresh(
            "calico",
            &json!({"headTop":"sprout","face":"heart-blush","headset":true}),
        );
        let mut session = Session::new(pet.clone());
        session.renew().unwrap();
        let mut lan = Lan::bind(Ipv4Addr::LOCALHOST, &session).await.unwrap();
        let code = session.invite.as_ref().unwrap().code.clone();
        let child = std::process::Command::new(std::env::var_os("MOMOYU_ISLAND_CLIENT").unwrap())
            .args([&lan.endpoint.address, &code, &lan.endpoint.pin])
            .spawn()
            .unwrap();
        let mut task = tokio::task::spawn_blocking(move || {
            let mut child = child;
            child.wait().unwrap()
        });
        let deadline = tokio::time::sleep(Duration::from_secs(30));
        tokio::pin!(deadline);
        let mut departure = false;
        loop {
            tokio::select! {
                res = &mut task => { assert!(res.unwrap().success()); break; }
                _ = &mut deadline => panic!("phone timed out"),
                _ = tokio::time::sleep(Duration::from_millis(450)), if session.paired() && !departure => {
                    departure = true;
                    pet.hop(true);
                    pet.land();
                    pet.stamp();
                    session.publish(&pet);
                }
                Some((call, tx)) = lan.inbox.recv() => {
                    let _ = tx.send(session.handle(call, &mut pet));
                    if pet.mood == Mood::PlayBall {
                        pet.hop(false);
                        pet.land();
                        pet.stamp();
                        session.publish(&pet);
                    }
                }
            }
        }
        assert_eq!(pet.today_pets, 1);
        assert!(!pet.phone());
        assert!(!session.paired());
    }
}
