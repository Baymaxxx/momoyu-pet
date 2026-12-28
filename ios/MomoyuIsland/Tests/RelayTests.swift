import Foundation

@main
struct RelayTests {
    static func main() async throws {
        var demo = CompanionState()
        for cat in Cat.allCases {
            demo.pet.cat = cat
            for outfit in DemoMode.outfits {
                demo.pet.wardrobeAccessories = outfit.items
                for place in [Place.toPhone, .phone, .toDesktop, .desktop] {
                    DemoMode.hop(&demo.pet, to: place)
                    if place == .phone {
                        let before = demo.pet.todayPets
                        demo.touch(.purr)
                        precondition(demo.pet.mood == .purr && demo.pet.todayPets == before + 1)
                        demo.touch(.playBall)
                        precondition(demo.pet.mood == .playBall && demo.pet.todayPets == before + 1)
                    }
                    let bytes = try JSONEncoder().encode(demo.pet)
                    let decoded = try JSONDecoder().decode(IslandCompanionSnapshot.self, from: bytes)
                    precondition(bytes.count < 4096 && decoded == demo.pet)
                }
            }
        }
        precondition(demo.pending.isEmpty && demo.pet.todayPets == 15)
        demo.pet.day = "yesterday"
        demo.pet.freshenDay()
        precondition(demo.pet.todayPets == 0)
        for address in ["8.8.8.8:123", "172.32.0.1:12", "localhost:1", "10.0.0.1:0", "192.168.1.1:12@host"] {
            precondition((try? Invitation(address: address, pin: "aabbccdd", code: "123456")) == nil)
        }
        print("Demo, clothes, day rollover and address validation passed")
        guard CommandLine.arguments.count == 4 else { return }
        let args = CommandLine.arguments
        let transport = LANTransport()
        let url = URL(string: "momoyuisland://pair?address=\(args[1])&code=\(args[2])&pin=\(args[3])")!
        let offer = try Invitation(url: url)
        let (link, initial) = try await transport.pair(offer)
        precondition(link.pin == args[3] && initial.snapshot.location == .desktop)
        precondition(initial.snapshot.cat == .huajuan && initial.snapshot.wardrobeAccessories.count == 3)
        var state = CompanionState(pairing: link)
        state.merge(initial)
        let landed = try await transport.snapshot(link, after: state.revision)
        state.merge(landed)
        precondition(state.pet.location == .phone && state.pet.mood == .nap)
        let first = state.touch(.purr)!
        let second = state.touch(.playBall)!
        let frame = try await transport.send(first, to: link)
        precondition(frame.snapshot.mood == .purr && frame.snapshot.todayPets == 1)
        state.merge(frame)
        precondition(state.pending.count == 1 && state.pet.mood == .playBall)
        let duplicate = try await transport.send(first, to: link)
        precondition(duplicate.snapshot.todayPets == 1)
        let result = try await transport.send(second, to: link)
        state.merge(result)
        state.merge(landed)
        precondition(state.pending.isEmpty && state.pet.todayPets == 1 && state.pet.mood == .playBall)
        let home = try await transport.snapshot(link, after: state.revision)
        precondition(home.snapshot.location == .desktop)
        try await transport.release(link)
        do {
            _ = try await transport.snapshot(link, after: nil)
            preconditionFailure("Revoked link was accepted")
        } catch SyncError.expired {}
        print("Pinned TLS, pairing, snapshot watch, optimistic touch, retries and recall passed")
    }
}
