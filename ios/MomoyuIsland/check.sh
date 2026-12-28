#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
export CARGO_TARGET_DIR="$HOME/.cache/momoyu-cargo-target"
out="$PWD/../../.cache/island"
mkdir -p "$out"
plutil -lint App/Info.plist Widget/Info.plist App/App.entitlements Widget/Widget.entitlements \
  Shared/PrivacyInfo.xcprivacy MomoyuIsland.xcodeproj/project.pbxproj
swiftc -frontend -parse -swift-version 6 Shared/*.swift App/*.swift
swiftc -frontend -parse -swift-version 6 Shared/*.swift Widget/*.swift
swiftc -swift-version 6 -target "$(uname -m)-apple-macosx14.0" -D ISLAND_LOOPBACK_TEST \
  Shared/Companion.swift Shared/LANTransport.swift Tests/RelayTests.swift -o "$out/phone"
swiftc -swift-version 6 -target "$(uname -m)-apple-macosx14.0" \
  Shared/Companion.swift Shared/ProtagonistPack.swift Tests/ArtProof.swift -o "$out/proof"
"$out/proof" "$out/cats.png"
export MOMOYU_ISLAND_CLIENT="$out/phone"
cargo test --manifest-path ../../src-tauri/Cargo.toml --locked --lib \
  native_plugins::island_hop -- --include-ignored --nocapture
if xcrun --sdk iphonesimulator --show-sdk-path >/dev/null 2>&1; then
  xcodebuild -project MomoyuIsland.xcodeproj -scheme MomoyuIsland -configuration Debug \
    -destination 'generic/platform=iOS Simulator' -derivedDataPath "$out/sim" CODE_SIGNING_ALLOWED=NO build
else
  echo "缺少 iOS 模拟器 SDK，已完成配置、语法、主角透明资产校验与本机跨语言回环检查。"
fi
