import CryptoKit
import Foundation
import Security
import os

protocol CompanionSyncTransport: Sendable {
    func pair(_ invitation: Invitation) async throws -> (Pairing, Frame)
    func release(_ link: Pairing) async throws
    func snapshot(_ link: Pairing, after revision: Int64?) async throws -> Frame
    func send(_ touch: Interaction, to link: Pairing) async throws -> Frame
}

enum SyncError: Error { case invalid, expired, disconnected }

struct Invitation: Sendable {
    let address: String
    let pin: String
    let code: String

    init(address: String, pin: String, code: String) throws {
        let halves = address.components(separatedBy: ":")
        let octets = halves[0].components(separatedBy: ".").compactMap { UInt8($0) }
        guard halves.count == 2, let port = UInt16(halves[1]), port > 0, octets.count == 4,
              octets.map({ String($0) }).joined(separator: ".") + ":\(port)" == address,
              Self.local(octets), [8, 64].contains(pin.count), pin.allSatisfy(\.isHexDigit),
              code.utf8.count == 6, code.utf8.allSatisfy({ (48...57).contains($0) })
        else { throw SyncError.invalid }
        self.address = address
        self.pin = pin.lowercased()
        self.code = code
    }

    init(url: URL) throws {
        guard url.scheme == "momoyuisland", url.host == "pair",
              let query = URLComponents(url: url, resolvingAgainstBaseURL: false)?.queryItems,
              query.count == 3, let address = query.first(where: { $0.name == "address" })?.value,
              let pin = query.first(where: { $0.name == "pin" })?.value, pin.count == 64,
              let code = query.first(where: { $0.name == "code" })?.value else { throw SyncError.invalid }
        try self.init(address: address, pin: pin, code: code)
    }

    private static func local(_ bytes: [UInt8]) -> Bool {
        #if ISLAND_LOOPBACK_TEST
        if bytes == [127, 0, 0, 1] { return true }
        #endif
        return bytes[0] == 10 || (bytes[0] == 172 && (16...31).contains(bytes[1])) ||
            (bytes[0] == 192 && bytes[1] == 168)
    }
}

// A manual invitation checks the printed prefix once. Save the whole certificate
// digest for every subsequent request. Scanning checks all 32 bytes immediately.
private final class PinnedPeer: NSObject, URLSessionTaskDelegate {
    let expected: String
    let confirmed = OSAllocatedUnfairLock<String?>(initialState: nil)

    init(_ expected: String) { self.expected = expected }

    func urlSession(_ session: URLSession, didReceive challenge: URLAuthenticationChallenge,
                    completionHandler: @escaping @Sendable (URLSession.AuthChallengeDisposition, URLCredential?) -> Void) {
        guard challenge.protectionSpace.authenticationMethod == NSURLAuthenticationMethodServerTrust,
              let trust = challenge.protectionSpace.serverTrust,
              let leaf = (SecTrustCopyCertificateChain(trust) as? [SecCertificate])?.first else {
            completionHandler(.cancelAuthenticationChallenge, nil)
            return
        }
        let pin = SHA256.hash(data: SecCertificateCopyData(leaf) as Data)
            .map { String(format: "%02x", $0) }.joined()
        guard pin.hasPrefix(expected) else {
            completionHandler(.cancelAuthenticationChallenge, nil)
            return
        }
        confirmed.withLock { $0 = pin }
        completionHandler(.useCredential, URLCredential(trust: trust))
    }

    func urlSession(_ session: URLSession, task: URLSessionTask,
                    willPerformHTTPRedirection response: HTTPURLResponse, newRequest request: URLRequest,
                    completionHandler: @escaping @Sendable (URLRequest?) -> Void) {
        completionHandler(nil)
    }
}

struct LANTransport: CompanionSyncTransport {
    func pair(_ invitation: Invitation) async throws -> (Pairing, Frame) {
        let (frame, pin) = try await request(invitation.address, invitation.pin, "pair", code: invitation.code)
        guard let token = frame.token, token.count == 64 else { throw SyncError.invalid }
        return (Pairing(address: invitation.address, pin: pin, token: token), frame)
    }

    func snapshot(_ link: Pairing, after revision: Int64?) async throws -> Frame {
        try await request(link.address, link.pin, "snapshot", token: link.token, revision: revision).0
    }

    func send(_ touch: Interaction, to link: Pairing) async throws -> Frame {
        try await request(link.address, link.pin, "interaction", token: link.token, body: JSONEncoder().encode(touch)).0
    }

    func release(_ link: Pairing) async throws {
        _ = try await request(link.address, link.pin, "release", token: link.token)
    }

    private func request(_ address: String, _ pin: String, _ path: String, code: String? = nil,
                         token: String? = nil, revision: Int64? = nil, body: Data? = nil) async throws -> (Frame, String) {
        guard let url = URL(string: "https://\(address)/v1/\(path)") else { throw SyncError.invalid }
        var request = URLRequest(url: url)
        request.httpMethod = path == "snapshot" ? "GET" : "POST"
        request.timeoutInterval = revision != nil ? 25 : code != nil ? 12 : 3
        if let code { request.setValue(code, forHTTPHeaderField: "X-Pair-Code") }
        if let token { request.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization") }
        if let revision { request.setValue(String(revision), forHTTPHeaderField: "X-After") }
        if let body {
            request.httpBody = body
            request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        }
        let peer = PinnedPeer(pin)
        let config = URLSessionConfiguration.ephemeral
        config.urlCache = nil
        config.httpCookieStorage = nil
        config.urlCredentialStorage = nil
        config.allowsCellularAccess = false
        let session = URLSession(configuration: config, delegate: peer, delegateQueue: nil)
        defer { session.invalidateAndCancel() }
        let (data, response) = try await session.data(for: request)
        guard let http = response as? HTTPURLResponse else { throw SyncError.disconnected }
        if http.statusCode == 401 { throw SyncError.expired }
        guard http.statusCode == 200, data.count < 4096,
              let fullPin = peer.confirmed.withLock({ $0 }) else { throw SyncError.invalid }
        return (try JSONDecoder().decode(Frame.self, from: data), fullPin)
    }
}
