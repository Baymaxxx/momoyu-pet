#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
: "${1:?请传入 iPhone UDID，可用 xcrun xctrace list devices 查看}"
: "${2:?请传入已在 Xcode 登录的开发团队 ID}"
device="$1"
team="$2"
bundle="${3:-site.dianmm.momoyu.island}"
out="$PWD/../../.cache/island/device"
xcodebuild -project MomoyuIsland.xcodeproj -scheme MomoyuIsland -configuration Debug \
  -destination "platform=iOS,id=$device" -derivedDataPath "$out" -allowProvisioningUpdates \
  DEVELOPMENT_TEAM="$team" MOMOYU_BASE_ID="$bundle" build
xcrun devicectl device install app --device "$device" "$out/Build/Products/Debug-iphoneos/MomoyuIsland.app"
xcrun devicectl device process launch --device "$device" "$bundle"
