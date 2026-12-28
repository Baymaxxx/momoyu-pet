//! The native lease survives the toolbox window. No sockets or observers before opt-in.
mod lan;
mod model;

use crate::{hot_update, AppState};
use lan::Session;
use model::{today, IslandCompanionSnapshot};
use serde_json::{json, Value};
use std::{
    sync::{atomic::Ordering, Mutex},
    time::Duration,
};
use tauri::{AppHandle, Emitter, Listener, Manager};
use tokio::{
    sync::mpsc,
    time::{sleep_until, Instant},
};

pub(super) const ID: &str = "island-hop";
const HOP: Duration = Duration::from_millis(520);
static ACTIVE: Mutex<Option<Lease>> = Mutex::new(None);

struct Lease {
    app: AppHandle,
    listeners: Vec<tauri::EventId>,
    task: tauri::async_runtime::JoinHandle<()>,
}

impl Drop for Lease {
    fn drop(&mut self) {
        for id in self.listeners.drain(..) {
            self.app.unlisten(id);
        }
        self.task.abort();
    }
}

enum Event {
    Display(bool),
    Refresh,
    Inspect,
    Renew,
    Send,
    Recall,
    Shown,
}

pub(super) fn stop() {
    if let Ok(mut active) = ACTIVE.lock() {
        active.take();
    }
}

fn can_start(state: &hot_update::PluginSystemSnapshot) -> bool {
    state.enabled.iter().any(|id| id == ID) && !state.faulted.contains_key(ID)
}

pub(super) fn sync(app: &AppHandle, state: &hot_update::PluginSystemSnapshot) {
    let Ok(mut active) = ACTIVE.lock() else {
        return;
    };
    if !can_start(state) {
        if active.take().is_some() && !state.faulted.contains_key(ID) {
            let _ = hot_update::runtime().plugin_kv_set(ID, Value::Null);
        }
        return;
    }
    if active.is_some() {
        return;
    }

    let (tx, rx) = mpsc::unbounded_channel();
    let mut listeners = vec![];
    let display = tx.clone();
    // macOS NSWorkspace / lock notifications and Windows WTS / power broadcasts
    // already converge here. This is a targeted event, so listen_any is essential.
    listeners.push(app.listen_any("kuro-display-sleep", move |ev| {
        if let Ok(away) = serde_json::from_str(ev.payload()) {
            let _ = display.send(Event::Display(away));
        }
    }));
    for name in ["kuro-settings", "kuro-wardrobe"] {
        let refresh = tx.clone();
        listeners.push(app.listen(name, move |_| {
            let _ = refresh.send(Event::Refresh);
        }));
    }
    let visibility = tx.clone();
    listeners.push(app.listen("kuro-pet-visibility", move |ev| {
        if ev.payload() == "true" {
            let _ = visibility.send(Event::Shown);
        }
    }));
    listeners.push(app.listen("momoyu-tool-action", move |ev| {
        let Ok(msg) = serde_json::from_str::<Value>(ev.payload()) else {
            return;
        };
        if msg["pluginId"] != ID {
            return;
        }
        let _ = tx.send(match msg["action"].as_str() {
            Some("inspect") => Event::Inspect,
            Some("renew") => Event::Renew,
            Some("send") => Event::Send,
            Some("recall") => Event::Recall,
            _ => return,
        });
    }));
    let handle = app.clone();
    let task = tauri::async_runtime::spawn(async move {
        if run(&handle, rx).await.is_err() {
            let _ = hot_update::runtime().report_plugin_fault(
                ID,
                "小猫没能连上手机，已回到桌面",
                Some(&handle),
            );
        }
    });
    *active = Some(Lease {
        app: app.clone(),
        listeners,
        task,
    });
}

struct Stage<'a> {
    app: &'a AppHandle,
    hidden_by_us: bool,
    away: bool,
}

impl Stage<'_> {
    fn transition(&mut self, away: bool) {
        self.away = away;
        if !away && self.hidden_by_us {
            self.hidden_by_us = false;
            let state = self.app.state::<AppState>();
            if !state.paused_guard.load(Ordering::Acquire)
                && state
                    .settings
                    .lock()
                    .is_ok_and(|s| !crate::should_hide_desktop_pet(&s))
                && !crate::APP_SHUTTING_DOWN.load(Ordering::Acquire)
            {
                crate::set_pet_visible(self.app, true);
            }
        }
        let _ = self.app.emit_to(
            "main",
            "momoyu-pet-presence",
            json!({
                "pluginId":ID, "presentation":"hop", "mode": if away { "away" } else { "normal" }
            }),
        );
    }

    fn land(&mut self) {
        if self.away && crate::is_pet_visible(self.app) {
            self.hidden_by_us = true;
            crate::set_pet_visible(self.app, false);
        }
    }
}

impl Drop for Stage<'_> {
    fn drop(&mut self) {
        if self.away {
            self.transition(false);
        }
    }
}

fn refresh_cat(app: &AppHandle, pet: &mut IslandCompanionSnapshot) -> bool {
    let state = app.state::<AppState>();
    let Ok(breed) = state.settings.lock().map(|s| s.cat_breed.clone()) else {
        return false;
    };
    let Ok(wardrobe) = state.wardrobe.lock() else {
        return false;
    };
    pet.refresh(&breed, &wardrobe.active_accessories)
}

/// A provider owns its credentials and wire format. The relay owns the cat,
/// transition timing, persistence and desktop visibility for every provider.
trait CompanionSyncTransport {
    type Request;
    async fn open(&mut self) -> std::io::Result<()>;
    fn paired(&self) -> bool;
    fn publish(&self, pet: &IslandCompanionSnapshot);
    async fn receive(&mut self) -> std::io::Result<Self::Request>;
    fn respond(&mut self, request: Self::Request, pet: &mut IslandCompanionSnapshot);
    fn panel(&self, pet: &IslandCompanionSnapshot) -> Value;
}

async fn run(app: &AppHandle, rx: mpsc::UnboundedReceiver<Event>) -> std::io::Result<()> {
    let saved = hot_update::runtime()
        .plugin_kv_get(ID)
        .ok()
        .flatten()
        .unwrap_or(Value::Null);
    let mut pet = IslandCompanionSnapshot::new(saved);
    refresh_cat(app, &mut pet);
    let transport = Session::new(pet.clone());
    relay(app, rx, pet, transport).await
}

async fn relay(
    app: &AppHandle,
    mut rx: mpsc::UnboundedReceiver<Event>,
    mut pet: IslandCompanionSnapshot,
    mut session: impl CompanionSyncTransport,
) -> std::io::Result<()> {
    let mut stage = Stage {
        app,
        hidden_by_us: false,
        away: false,
    };
    session.open().await?;
    let mut landing = None;
    let mut preview_end = None;
    let mut midnight = tokio::time::interval(Duration::from_secs(30));
    midnight.set_missed_tick_behavior(tokio::time::MissedTickBehavior::Skip);
    loop {
        let mut changed = pet.roll_day(today());
        let mut hop = None;
        let before = pet.updated_at;
        let count = pet.today_pets;
        tokio::select! {
            message = rx.recv() => match message {
                None => return Ok(()),
                Some(Event::Refresh) => {
                    changed |= refresh_cat(app, &mut pet);
                    if !changed { continue; }
                }
                Some(Event::Inspect) => {}
                Some(Event::Renew) => {
                    session.open().await?;
                    hop = Some(false);
                }
                Some(Event::Send) => {
                    hop = Some(true);
                    if !session.paired() { preview_end = Some(Instant::now() + Duration::from_secs(8)); }
                }
                Some(Event::Shown | Event::Recall) => hop = Some(false),
                Some(Event::Display(away)) => {
                    if !away || session.paired() { hop = Some(away); }
                }
            },
            _ = deadline(landing) => {
                landing = None;
                stage.land();
                pet.land();
                changed = true;
            }
            _ = deadline(preview_end) => hop = Some(false),
            _ = midnight.tick() => {
                changed |= pet.roll_day(today());
                if !changed { continue; }
            },
            request = session.receive() => {
                changed |= pet.roll_day(today());
                let was_paired = session.paired();
                session.respond(request?, &mut pet);
                if was_paired && !session.paired() { hop = Some(false); }
                if pet.today_pets != count {
                    let _ = hot_update::runtime().plugin_kv_set(ID, json!({"day":pet.day, "todayPets":pet.today_pets}));
                }
            }
        }
        if let Some(away) = hop {
            if !away {
                preview_end = None;
            }
            if pet.hop(away) {
                stage.transition(away);
                landing = Some(Instant::now() + HOP);
                changed = true;
            }
        }
        if changed && pet.updated_at == before {
            pet.stamp();
            session.publish(&pet);
        }
        let _ = app.emit_to("menu", "momoyu-island-state", session.panel(&pet));
    }
}

async fn deadline(at: Option<Instant>) {
    match at {
        Some(at) => sleep_until(at).await,
        None => std::future::pending().await,
    }
}

#[cfg(test)]
#[test]
fn only_explicit_unfaulted_opt_in_can_start_a_lease() {
    for store in [false, true] {
        let mut state = hot_update::PluginSystemSnapshot {
            is_store_packaged: store,
            ota_plugins_allowed: !store,
            enabled: vec![],
            installed_ota: Default::default(),
            faulted: Default::default(),
            remote_catalog: vec![],
            catalog_version: None,
        };
        assert!(!can_start(&state));
        state.enabled.push("travel-frog".into());
        assert!(!can_start(&state));
        state.enabled.push(ID.into());
        assert!(can_start(&state));
        state.faulted.insert(ID.into(), "test".into());
        assert!(!can_start(&state));
        state.enabled.clear();
        state.faulted.clear();
        assert!(!can_start(&state));
    }
}
