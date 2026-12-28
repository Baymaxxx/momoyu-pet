# 摸摸鱼 · 跳岛小窝

在 iPhone 上选猫、换装、点「一键试玩 · 跳上灵动岛」即可开始，无需电脑或账号。锁上手机，在实时活动点「摸摸头」看小猫眯眼、今日摸摸加一，再点「逗猫球」看它抱球。打开手机上的摸摸鱼，点「模拟解锁 · 唤回桌面」，实时活动应结束。

![黑米、花卷、奶盖的睡姿、探头、呼噜、抱球与紧凑态](Tests/Cats.png)

上图由 `Tests/ArtProof.swift` 直接运行两端视图共用的 `CatArt` 绘制，最后一列是紧凑态放大图。实际灵动岛间距与锁屏布局还需在设备上查看。

## 真机安装

使用 Xcode 16 或更新版本、支持所接 iPhone 的 SDK 和 iOS 18+。首次安装请解锁并信任这台 Mac，开启开发者模式，在 Xcode 登录具备 App Groups 权限的团队。在仓库根目录运行以下命令。

```sh
xcrun xctrace list devices
ios/MomoyuIsland/device.sh "$IPHONE_UDID" "$TEAM_ID"
```

脚本会自动签名、安装并启动，第三个可选参数可覆盖默认的 `site.dianmm.momoyu.island`。如团队需手动分配能力，请为所选 ID 及其 `.widget` 扩展同时启用 `group.<所选 ID>`。可直接打开 `MomoyuIsland.xcodeproj`，选中 `MomoyuIsland` 方案，两个目标选择同一团队。已提交共享方案。更改工程结构后可在本目录运行 `xcodegen generate` 重新生成。

## 同一 Wi-Fi 下验收

1. 在 macOS 或 Windows 打开桌面端。开发环境可在仓库根目录执行下列命令。新档案首次启动时「跳岛小窝」应处于关闭状态，桌面没有常驻提示，也没有跳岛监听端口。

   ```sh
   export CARGO_TARGET_DIR="$HOME/.cache/momoyu-cargo-target"
   MOMOYU_PROFILE_DIR="$(mktemp -d)" npm run tauri:dev
   ```

2. 打开「百宝箱 → 跳岛小窝」。用 iPhone 系统相机扫描二维码，核对印记后点「连上小窝」，允许本地网络访问。也可在手机的「和电脑配对」手填地址（含端口）、六位暗号和八位印记。若找不到小窝，检查两台设备能否互访，关闭访客网络隔离，点「换个暗号」重新取址。
3. 先让手机上的摸摸鱼留在前台。依次换上黑米、花卷、奶盖及装扮。试「送小猫去手机试玩」和「唤回桌面」，再用电脑实际锁屏与解锁。未配对时只能在桌面预演，8 秒后自动回来。
4. 长按灵动岛查看整只猫、短句和两个按钮，也可锁上手机直接互动。返回电脑检查今日摸摸和最近心情。添加「跳岛小窝」桌面小组件和锁屏矩形小组件，轻点可接猫或同步回家状态。
5. 断网摸摸，恢复网络再打开手机上的摸摸鱼，确认只累计一次。试「断开并换暗号」及收起小窝，旧连接应失效，桌面猫应回来。电脑重开或局域网地址改变后请重新扫码。

**运行边界**　自动接力依赖手机可执行和电脑可达。手机应用在前台时保持一条长轮询。小猫在岛上时，手机退到后台会申请[有限的后台时间](https://developer.apple.com/documentation/uikit/extending-your-app-s-background-execution-time)完成回程，最多等待 20 秒。iOS 挂起应用后，局域网消息无法单独唤醒它。此时点小组件或回到前台同步。电脑完全休眠时网络可能先断开，互动保存在手机，原会话恢复后再送达。实时活动的启动条件见 [Apple ActivityKit 说明](https://developer.apple.com/documentation/activitykit/displaying-live-data-with-live-activities)。目前仅使用局域网，CloudKit 和 APNs 留作后续 `CompanionSyncTransport` 实现。

## 同步约定

桌面入口在 `src/plugins/islandHopPlugin.ts`，原生生命周期与协议位于 `src-tauri/src/native_plugins/island_hop/`。iPhone 的 `Shared/` 提供快照、状态合并、传输、猫咪绘制和锁屏互动。`App/` 负责试玩和配对，`Widget/` 负责实时活动和小组件，`Tests/` 不随应用打包。

`IslandCompanionSnapshot` 使用下列 JSON 字段。

| 字段 | 取值 |
| --- | --- |
| `cat` | `heimi`、`huajuan`、`naigai` |
| `wardrobeAccessories` | 内置装扮列表，含 `slot`、`id`、`color`、`accent`、`x`、`y`、`scale`。不传自定义图片、文件路径或个人资料 |
| `location` | `on_desktop` → `hopping_to_phone` → `on_phone_island` → `hopping_to_desktop` → `on_desktop` |
| `mood` | `nap`、`peek`、`purr`、`play_ball` |
| `todayPets`、`day`、`updatedAt` | 当天摸摸次数、本地日期 YYYY-MM-DD、递增的 Unix 毫秒 |

启用后桌面只绑定一个私网 IPv4 地址的随机端口，每次重新取址生成临时 TLS 证书。二维码包含完整 SHA-256 证书印记，手动配对首次校验印记前八位，之后保存完整印记。一次连接一部手机。桌面只保存当天次数和日期，手机将凭据与未送达互动保存在受保护的应用私有文件中。App Group 仅共享小组件快照。

| 请求 | 行为 |
| --- | --- |
| `POST /v1/pair` | `X-Pair-Code` 暗号 120 秒有效，最多尝试五次。成功后立即作废，返回令牌和首帧 |
| `GET /v1/snapshot` | 此后均需 Bearer 令牌。传入 `X-After` 为上次 `updatedAt` 时，等待变化或 20 秒超时 |
| `POST /v1/interaction` | `sequence` 从 1 递增，`action` 为 `purr` 或 `play_ball`，`day` 为互动日期。响应中的 `ack` 确认已连续处理到的序号，重试不重复计数 |
| `POST /v1/release` | 断开配对，撤销旧令牌，唤回小猫 |

## 本地检查与模拟器

在仓库根目录执行 `ios/MomoyuIsland/check.sh`，会检查工程配置和 Swift 6 语法，绘制三猫样张，并用 Swift 客户端与 Rust 服务进行真实 HTTPS 回环。仅使用本机回环和临时凭据。装有 iOS 模拟器 SDK 时脚本还会编译主应用与扩展。选择灵动岛机型（例如 iPhone 16 Pro）后可用以下命令安装与截图。

```sh
xcrun simctl list devices available
xcrun simctl bootstatus "$SIM_ID" -b
open -a Simulator
xcrun simctl install "$SIM_ID" .cache/island/sim/Build/Products/Debug-iphonesimulator/MomoyuIsland.app
xcrun simctl launch "$SIM_ID" site.dianmm.momoyu.island
# 手动完成试玩，回到主屏幕或打开锁屏卡片后截图
xcrun simctl io "$SIM_ID" screenshot .cache/island/demo.png
```
