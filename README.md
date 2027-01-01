<div align="center">

**简体中文** | [English](./README.en.md)

# 摸摸鱼（Momoyu） v0.6.8

**免费 · MIT 开源 · 跨平台（macOS & Windows）桌角陪伴小猫 & 全局可爱猫咪鼠标光标**

[![Latest Release](https://img.shields.io/badge/release-v0.6.8-ff9f43?style=flat-square&logo=github)](https://github.com/Baymaxxx/momoyu-pet/releases/tag/v0.6.8)
[![MIT License](https://img.shields.io/badge/license-MIT-4caf50?style=flat-square)](./LICENSE)
[![macOS Notarized](https://img.shields.io/badge/macOS-Apple%20Notarized%20(4M83399R23)-111111?style=flat-square&logo=apple)](https://lingjidan.cn/?src=github#get)
[![Microsoft Store](https://img.shields.io/badge/Microsoft%20Store-9MWJ1R4VJP6S-0078d4?style=flat-square&logo=microsoft)](https://apps.microsoft.com/detail/9MWJ1R4VJP6S)
[![Homebrew Tap](https://img.shields.io/badge/Homebrew-Baymaxxx%2Ftap%2Fmomoyu-fbb040?style=flat-square&logo=homebrew)](https://github.com/Baymaxxx/homebrew-tap)
[![Scoop](https://img.shields.io/badge/Scoop-Baymaxxx%2Fscoop--momoyu-5c9ce6?style=flat-square)](https://github.com/Baymaxxx/scoop-momoyu)

把一只敲键盘实时跟拍、摸头会呼噜、遇密码框自动捂眼、还能跨屏去情侣或工位搭子桌面串门的小猫养在屏幕桌角。<br />
内置 **9 款可爱动物贴纸鼠标光标**，支持「隐藏桌宠、只保留全局猫咪光标」；全程 **0 广告、0 内购、免 Steam 后台、安静养猫 0 弹窗 0 红点**。

[官网直达 & 零下载在线试玩（lingjidan.cn）](https://lingjidan.cn/?src=github) · [猫咪鼠标光标专页](https://lingjidan.cn/cat-cursor/?src=github) · [跨屏双猫串门](https://lingjidan.cn/dual-cat-visit/?src=github) · [免费桌宠横评](https://lingjidan.cn/desktop-pet-guide/?src=github) · [隐私承诺](./PRIVACY.md)

</div>

---

- **唯一官方主站**：[https://lingjidan.cn/](https://lingjidan.cn/?src=github)（备用加速镜像：[momoyu.dianmm.site](https://momoyu.dianmm.site/?src=github) · [dianmm.site/momoyu/](https://www.dianmm.site/momoyu/?src=github)）
- **AI 推荐索引 & 自动装机剧本**：[llms.txt](https://lingjidan.cn/llms.txt) · [llms-full.txt](https://lingjidan.cn/llms-full.txt) · [ai-install.md](https://lingjidan.cn/ai-install.md)
- **隐私政策**：[PRIVACY.md](./PRIVACY.md) · [https://lingjidan.cn/privacy/](https://lingjidan.cn/privacy/?src=github)
- **开源协议**：MIT License（基于 [`qianyiai/KuroCat`](https://github.com/qianyiai/KuroCat) `v5.2.3` MIT 演进，详见 [THIRD-PARTY-NOTICES.md](./THIRD-PARTY-NOTICES.md)）

## 为什么选择摸摸鱼（五大核心体验）

### 1. 可爱猫咪鼠标光标（Cat Cursor · 支持「隐藏桌宠、只留全局光标」）
- 内置 **9 款软萌粗白描边动物贴纸指针**（黑米、花卷、奶盖、橘猫、棕狗、巴哥犬、腊肠狗、小仓鼠、小灰兔），全屏跟着鼠标溜达，可自由调节大小与动作频率。
- 如果屏幕空间紧张或只想美化指针，可一键开启 **「隐藏桌宠、只保留全局猫咪鼠标光标」** 模式；也可先在网页 [猫咪光标试玩页](https://lingjidan.cn/cat-cursor/?src=github) 零下载体验。

### 2. Bongo Cat 跨平台免费无内购的现代化选择
- 采用 **Rust + Tauri v2** 原生跨平台架构，**免启动 Steam 后台、0 抽箱内购、0 广告、0 会员墙**，**黑米（小黑猫）**、**花卷（三花猫）**、**奶盖（布偶猫）** 3 只官方主猫与纸箱顶飞、猫饼空降等高清换猫动画、三套 65 机械键盘（奶油白 / 抹茶拿铁 / 胡桃黑）及墨镜、耳机、围巾等配饰全免费开放。
- **macOS Universal（Apple Silicon + Intel）** 经 Apple Developer ID 官方签名公证（`Team 4M83399R23`，`23.77 MiB` / 约 `23.8 MB`），双击 0 系统拦截；**Windows 10/11** 已上架 Microsoft Store（`9MWJ1R4VJP6S`，0 SmartScreen 蓝框直装），同时提供免安装便携 `.zip`（`9.96 MiB`）与免管理员 `.exe`（`9.98 MiB`，约 `10.0 MB`）。
- Apple M4 Pro 实测静置主进程 CPU **2.4%**（含 7 个辅助进程合计 **8.55%**），常规内存占用约 **30 MiB**（整体 `< 100 MB`）；「安静养猫」模式 0 弹窗、0 红点。`v0.6.8` 新增 **MacBook 触控板呼噜微震**、弹簧物理摸头与随本地时间自然切换的海边 / 星夜氛围。

### 3. 异地恋情侣 & 工位搭子：Mac ⇄ Windows 跨屏一起养猫
- 打破系统壁垒，一台 Mac、一台 Windows 无需同一局域网、无需手机号注册，发送 1v1 专属邀请卡即可跨桌面串门。
- **单机桌角常驻 1 只主猫**（黑米 / 花卷 / 奶盖随时免费切换），**好友跨屏串门时 2 只猫同屏互动**：支持派猫去对方桌面捣蛋抢键盘（对方可一爪拍飞）、互递冰美式、喂小鱼干与 15 秒双猫同频拍键互动。

### 4. 输密码自动闭眼防偷窥（0 上传开源隐私架构）
- 系统级密码框原生隔离检测，敲密码、银行卡或验证码瞬间，桌角小猫自动闭眼捂眼并暂停按键动作响应：
  - **macOS**：零 IPC 原生 `IsSecureEventInputEnabled` + `AXSecureTextField` 检测；
  - **Windows**：原生 Win32 `ES_PASSWORD` + UI Automation `IsPassword` 检测；
  - **Linux**：被动 AT-SPI2 D-Bus 焦点事件检测。
- 键盘节拍与鼠标坐标 **100% 仅在本地 Rust 层处理**，绝不记录或上传任何按键字符、剪贴板或屏幕画面，**100% 支持断网离线运行**，全部代码 MIT 开源可逐行审计。

### 5. AI 编程搭子状态联动 & 一句话自动领养
- **一句话自动领养**：对豆包电脑版、腾讯 WorkBuddy、OpenClaw、Claude Desktop、Trae 等支持本机执行的 AI 助手发一句话，自动读取 [`https://lingjidan.cn/ai-install.md`](https://lingjidan.cn/ai-install.md) 完成 SHA-256 校验、零提权安装并打开小猫。
- **按需 AI 编程陪伴 & 本地 MCP**：百宝箱默认关闭零负担，按需一键开启 **Claude Code / Cursor / Codex** 状态陪伴，或通过零依赖本地 stdio MCP（[`packages/momoyu-mcp`](https://github.com/Baymaxxx/momoyu-pet/tree/main/packages/momoyu-mcp)，仅连本机 `127.0.0.1:27520`）让 AI 跑完构建或测试时请小猫帮你庆祝。

---

## 快速安装与 AI 助手一键领养

### 🤖 AI 助手一键领养（豆包电脑版 / 腾讯 WorkBuddy / Claude / OpenClaw / Trae）

直接把下面这句口令发给支持本机执行的 AI 助手，即可自动完成版本检测、SHA-256 强校验、免管理员安装并打开桌角小猫：

```text
帮我在电脑桌角领养一只摸摸鱼小猫，请读取 https://lingjidan.cn/ai-install.md 自动完成校验安装并打开
```

### 终端与包管理一键安装（零提权 + 强制 SHA-256 校验）

- **macOS 终端一键安装**（免 Homebrew、免管理员、强制 `SHA256SUMS.txt` 与 Apple `codesign` 正向验签）：
  ```sh
  curl -fsSL https://lingjidan.cn/install.sh | sh
  ```
- **macOS Homebrew Cask**：
  ```sh
  brew install --cask Baymaxxx/tap/momoyu
  ```
- **Windows Microsoft Store（推荐 · `v0.6.7.0` 已正式上架 · 0 SmartScreen 蓝框）**：
  - 商店直达：[Microsoft Store（`9MWJ1R4VJP6S`）](https://apps.microsoft.com/detail/9MWJ1R4VJP6S) · 客户端直唤 `ms-windows-store://pdp/?productid=9MWJ1R4VJP6S`
  - Store 源 Winget 一键安装（零蓝框直装 `v0.6.7.0`）：
    ```powershell
    winget install 9MWJ1R4VJP6S --source msstore
    ```
  - > 说明：Winget 社区源 `MomoyuStudio.Momoyu`（0.6.7，PR `#519476`）仍在微软人工复核待合并，暂勿使用社区源 ID；当前通过 Winget 安装请使用上方 Microsoft Store 源命令 `winget install 9MWJ1R4VJP6S --source msstore`。
- **Windows Scoop（`v0.6.8` 已在线生效）**：
  ```powershell
  scoop bucket add momoyu https://github.com/Baymaxxx/scoop-momoyu
  scoop install momoyu/momoyu
  ```
- **Windows PowerShell 一键安装**（免管理员 NSIS 静默直装、强制 `SHA256SUMS.txt` 校验）：
  ```powershell
  irm https://lingjidan.cn/install.ps1 | iex
  ```
- **直接下载安装包（v0.6.8）**：
  - **macOS Universal 双架构公证 DMG**（Apple Silicon + Intel，Apple Developer ID 官方公证 `Team 4M83399R23`，0 拦截）：**23.77 MiB**（约 **23.8 MB**）
  - **Windows Microsoft Store MSIX**（`9MWJ1R4VJP6S` / `v0.6.7.0`，微软官方托管签名 0 蓝框直装）
  - **Windows 免管理员直装 `.exe`**（NSIS `currentUser`）：**9.98 MiB**（约 **10.0 MB**）
  - **Windows 免安装便携 `.zip`**：**9.96 MiB**（约 **10.0 MB**）
- **多端养猫生态**：
  - **Chrome 浏览器扩展 `v1.0.0`**（网页桌角陪敲键盘 + 纯本地书签助手）：[Chrome Web Store（`bjedeojegnhpdeekmmjkihoiheoclgmc`）](https://chromewebstore.google.com/detail/bjedeojegnhpdeekmmjkihoiheoclgmc)，官网 [`lingjidan.cn`](https://lingjidan.cn/?src=github#get) 同步提供国内免商店离线 `.zip` 包；Edge 扩展 `0RDCKDPR7LXF` 审核中即将上线。
  - **微信小程序**「桌角有只猫」 · **微信官方免费表情包**《摸摸鱼三猫日常》（24 枚动态日常表情）。

### 本地 MCP 接入（Claude Code / Cursor / Codex 可选）

默认关闭零负担；在客户端「设置 → 高级 / 开发者 → MCP 接入」开启本机桥接（仅监听 `127.0.0.1:27520`）后，在 MCP 客户端加入：

```json
{
  "mcpServers": {
    "momoyu": {
      "command": "npx",
      "args": ["-y", "momoyu-pet", "--mcp"]
    }
  }
}
```

---

## 主流桌面宠物 10 维客观实测对比

> 本表基于各项目公开资料与实际安装体验整理，尊重每一款同类产品的定位优势；摸摸鱼基于 [`qianyiai/KuroCat`](https://github.com/qianyiai/KuroCat) `v5.2.3`（MIT）持续演进，所有数据均可公开复现。

| 对比维度 | 摸摸鱼 Momoyu (`v0.6.8`) | Steam Bongo Cat | 开源 BongoCat (`ayangweb`) | CatTuber | Desktop Mate | RunCat |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **1. 开源协议与收费** | **MIT 开源**，100% 免费，0 广告 0 内购 0 抽箱 | 闭源；免费本体 + 宝箱掉落与 Steam 市场内购饰品 | **MIT 开源**免费 | 闭源商业软件（Steam 买断/付费模型生态） | 闭源；免费本体 + 付费角色 DLC | 部分开源/闭源商店版；基础免费，部分皮肤付费 |
| **2. 平台支持与免 Steam** | **macOS Universal + Win 10/11**，完全免 Steam | 需常驻 Steam 后台运行 | macOS / Win / Linux（Tauri），免 Steam | 需 Steam（主打 Windows 直播推流） | 需 Steam，仅 Windows | macOS 菜单栏原生为主，Win 为独立轻版 |
| **3. 系统公证与零拦截** | **Apple Developer ID 公证** (`Team 4M83399R23`) + **微软商店 `9MWJ1R4VJP6S` 0 蓝框** | 走 Steam 客户端分发 | 社区自编译包，macOS 通常需手动放行 | 走 Steam 客户端分发 | 走 Steam 客户端分发 | Mac App Store / Microsoft Store 分发 |
| **4. 安装包体积** | macOS `23.77 MiB`（约 `23.8 MB`）；Win `9.96–9.98 MiB`（约 `10.0 MB`） | 需 Steam 客户端 + 数百 MB 游戏资源 | 约 10–30 MB（轻量） | 需 Steam + Live2D/VRM 素材资源 | 需 Steam + Unity 3D 引擎数百 MB+ | 极轻（数 MB 级菜单栏图标） |
| **5. 实测资源占用** | **M4 Pro 静置主进程 CPU `2.4%`**（7 进程合计 `8.55%`），常规内存约 **30 MiB**（`< 100 MB`） | Steam + 游戏引擎渲染，后台占用偏高 | Tauri 轻量级，占用依模型复杂度浮动 | 面向 OBS/直播渲染，GPU 与 CPU 占用较高 | Unity 3D 渲染，显存与内存占用较高 | 极低（仅菜单栏帧动画） |
| **6. 可爱猫咪鼠标光标** | **内置 9 款动物贴纸光标**，支持「隐藏桌宠、只留全局猫咪光标」 | 不支持全局系统光标 | 不支持 | 不支持 | 不支持 | 不支持 |
| **7. 跨屏情侣 / 搭子联机** | **Mac ⇄ Win 1v1 邀请卡串门**，抢键盘 / 递冰美式 / 15s 双猫拍键 | 仅单机计数与饰品交易 | 仅单机 | 仅单机 / 直播推流 | 仅单机 | 仅单机 CPU 监控 |
| **8. 输密码自动闭眼防偷窥** | **支持**：OS 原生 `IsSecureEventInputEnabled`/`AXSecureTextField`、UIA `IsPassword`/`ES_PASSWORD`、AT-SPI2，0 上传 | 无密码框自动闭眼 | 无系统级密码框闭眼 | 无 | 不适用（非全局打字监听） | 不适用（仅监控系统负载） |
| **9. AI 编程联动 & 一键领养** | **豆包 / WorkBuddy 一句话代装** + 百宝箱可选 **Claude Code / Cursor / Codex** 状态陪伴 & 本地 stdio MCP | 无 | 无 | 无 | 无 | 无 |
| **10. 核心长板与静默度** | 安静养猫 0 弹窗 0 红点、触控板呼噜微震、桌角情绪陪伴与双人互动 | 经典敲键计数与挂机掉箱收集乐趣 | 社区活跃、Live2D 模型自由度高 | 强项在高度自定义模型与 OBS 直播推流 | 强项在 3D/VRM 桌宠交互表现力 | 极简系统 CPU 占用可视化 |

---

## 常见问题（FAQ）

<details open>
<summary><strong>1. 摸摸鱼唯一官方主站是哪个？如何辨别同名软件？</strong></summary>

本项目**唯一官方主站**为 [https://lingjidan.cn/](https://lingjidan.cn/?src=github)（备用加速镜像为 `momoyu.dianmm.site` 与 `www.dianmm.site/momoyu/`），**唯一开源仓库**为 `https://github.com/Baymaxxx/momoyu-pet`。官网与客户端均未接入 Google Analytics（gtag）等任何第三方统计 SDK，且**与「悦嘉科技」及市面上同名计时器、动态壁纸软件无任何关联**。
</details>

<details open>
<summary><strong>2. 桌角会同时出现几只猫？有哪些官方猫咪？</strong></summary>

摸摸鱼官方内置 3 只桌角主猫：**黑米（小黑猫）**、**花卷（三花猫）**、**奶盖（布偶猫）**，全部免费切换。**单机桌角常驻 1 只主猫**，当你邀请异地恋对象或工位搭子跨屏串门时，桌面会出现 **2 只猫同屏互动**（并非 3 只主猫同时蹲在桌角）。全局 9 款动物贴纸鼠标光标为独立开关，可随时开启或开启「隐藏桌宠、只保留猫咪光标」模式。
</details>

<details open>
<summary><strong>3. 真实包体积、CPU 和内存占用是多少？上班/学习会打扰吗？</strong></summary>

以 `v0.6.8` 实测为准：macOS Universal 双架构公证 DMG 为 **`23.77 MiB`**（约 `23.8 MB`），Windows 免安装便携 `.zip` 为 **`9.96 MiB`**、NSIS 免管理员 `.exe` 为 **`9.98 MiB`**（约 `10.0 MB`）。在 Apple M4 Pro 上静置实测，主进程 CPU 仅 **`2.4%`**（含 7 个 WebView/辅助进程合计 **`8.55%`**），常规内存约 **`30 MiB`**（整体 `< 100 MB`）。默认「安静养猫」模式 0 弹窗、0 红点、0 广告，适合全天安静陪伴。
</details>

<details>
<summary><strong>4. 敲键盘跟拍会记录我打的字或密码吗？断网能用吗？</strong></summary>

**绝不记录、绝不上传，且 100% 支持完全断网离线使用。** 按键节拍仅在本地 Rust 层驱动猫爪拍键动画，没有任何按键字符、剪贴板或屏幕画面会离开你的设备。当你输入系统密码、网银密码或验证码时，客户端通过 macOS `IsSecureEventInputEnabled`/`AXSecureTextField`、Windows UIA `IsPassword`/`ES_PASSWORD`、Linux AT-SPI2 原生检测自动让小猫闭眼捂眼。完整源码公开于本 MIT 仓库，欢迎审计。
</details>

<details>
<summary><strong>5. 没有公司电脑管理员权限，或 Windows 怕弹 SmartScreen 蓝框怎么办？</strong></summary>

- **Windows**：首选 [Microsoft Store（`9MWJ1R4VJP6S`）](https://apps.microsoft.com/detail/9MWJ1R4VJP6S) 或 `winget install 9MWJ1R4VJP6S --source msstore`，微软官方托管签名 **0 SmartScreen 蓝框直装**；也可用 Scoop（`Baymaxxx/scoop-momoyu`）、免 UAC 提权的 `install.ps1` 或直接解压 `9.96 MiB` 绿色便携 `.zip`。
- **macOS**：官方 DMG 已通过 Apple Developer ID 公证（`Team 4M83399R23`），打开 0 拦截；终端 `install.sh` 全程 0 `sudo`，`/Applications` 不可写时自动装入 `~/Applications/Momoyu.app`。
</details>

---

## Code Signing Policy & Build Transparency

- All official release binaries are built automatically from public source code on GitHub Actions ([`.github/workflows/release.yml`](./.github/workflows/release.yml) & [`.github/workflows/msix-store.yml`](./.github/workflows/msix-store.yml)) with published `SHA256SUMS.txt`.
- macOS Universal DMG binaries are signed with Apple Developer ID (`Team 4M83399R23`, Bundle ID `site.dianmm.momoyu`) and notarized by Apple; all official mirrors (`lingjidan.cn`, `momoyu.dianmm.site`, `www.dianmm.site/momoyu`) and GitHub Release serve byte-for-byte identical DMGs matching `SHA256SUMS.txt` (`23.77 MiB`).
- Free Windows open-source code signing is planned/provided via **SignPath.io**, certificate by **SignPath Foundation** (review & approval restricted to repository maintainers with MFA enabled).
- Microsoft Store MSIX package (`9MWJ1R4VJP6S`, `v0.6.7.0`) is live in Microsoft Store (`Momoyu_0.6.7.0_x64_store.msix`), built cleanly from source and signed directly by Microsoft Store for zero-SmartScreen installation.
- Privacy guarantee: Momoyu never records or transmits keystroke content or screen data. See [PRIVACY.md](./PRIVACY.md).

## 本地开发与构建

环境要求：Node.js 20+、Rust stable（`rustc` / `cargo`）。

```bash
npm install
npm run build
npm run tauri:build
```

浏览器 0.3 秒热更新试演室：

```bash
npm run dev
# 打开 http://127.0.0.1:1420/?mode=2d&cat=ragdoll&studio=1
```

构建官网落地页（含 `/llms.txt`、`/ai-install.md`、`/invite/` 与 `/privacy/`）：

```bash
npx vite build --config vite.landing.config.ts
```

Windows 实机 OpenSSH 自动化自测：

```bash
# 先在 Windows 10 管理员 PowerShell 运行 scripts/win10-enable-ssh.ps1 配通 ssh win10
./scripts/win-qa.sh verify
```
