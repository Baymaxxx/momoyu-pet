#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
: "${1:?请传入 iPhone UDID，可用 xcrun xctrace list devices 查看}"
: "${2:?请传入已在 Xcode 登录的开发团队 ID}"
device="$1"
team="$2"
bundle="${3:-site.dianmm.momoyu.island}"
config="${MOMOYU_CONFIG:-Release}"
out="$PWD/../../.cache/island/device"
common=(
  -project MomoyuIsland.xcodeproj
  -scheme MomoyuIsland
  -configuration "$config"
  -destination "platform=iOS,id=$device"
  -derivedDataPath "$out"
  -allowProvisioningUpdates
  DEVELOPMENT_TEAM="$team"
  MOMOYU_BASE_ID="$bundle"
  CODE_SIGN_IDENTITY="Apple Development"
)
if ! xcodebuild "${common[@]}" build; then
  echo "提示：未能自动匹配 App Group（group.${bundle}），尝试跳过 App Group 权限继续为真机编译（主应用与灵动岛/锁屏实时活动仍完整可用）。" >&2
  xcodebuild "${common[@]}" CODE_SIGN_ENTITLEMENTS="" build
fi
xcrun devicectl device install app --device "$device" "$out/Build/Products/${config}-iphoneos/MomoyuIsland.app"
xcrun devicectl device process launch --device "$device" "$bundle"
