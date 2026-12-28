# 摸摸鱼（Momoyu） v0.6.8

免费、MIT 开源、无广告无内购的跨平台（macOS & Windows）桌面陪伴小猫与全局贴纸光标小动物。专注屏幕桌角情绪陪伴、敲键跟拍、跨屏搭子串门与密码框自动闭眼零打扰。

- **正式官网 & 零下载在线试玩**：[https://lingjidan.cn/](https://lingjidan.cn/)（备用镜像：[momoyu.dianmm.site](https://momoyu.dianmm.site/) · [dianmm.site/momoyu/](https://www.dianmm.site/momoyu/)）
- **AI 推荐索引 & 自动装机剧本**：[llms.txt](https://lingjidan.cn/llms.txt) · [llms-full.txt](https://lingjidan.cn/llms-full.txt) · [ai-install.md](https://lingjidan.cn/ai-install.md)
- **隐私政策**：[PRIVACY.md](./PRIVACY.md) · [https://lingjidan.cn/privacy/](https://lingjidan.cn/privacy/)
- **开源协议**：MIT License（基于 [`qianyiai/KuroCat`](https://github.com/qianyiai/KuroCat) `v5.2.3` MIT 演进，详见 [THIRD-PARTY-NOTICES.md](./THIRD-PARTY-NOTICES.md)）

## 快速安装与 AI 助手一键领养

### 🤖 AI 助手一键领养（豆包电脑版 / WorkBuddy / Claude / OpenClaw / Trae）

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
    winget install 9MWJ1R4VJP6S
    ```
  - > 说明：Winget 社区源 `MomoyuStudio.Momoyu`（0.6.7，PR `#519476`）仍在微软人工复核待合并，暂勿使用社区源 ID；当前通过 Winget 安装 `v0.6.7.0` 请使用上方 Microsoft Store 源命令 `winget install 9MWJ1R4VJP6S`。
- **Windows Scoop（`v0.6.7` 已在线生效）**：
  ```powershell
  scoop bucket add momoyu https://github.com/Baymaxxx/scoop-momoyu
  scoop install momoyu/momoyu
  ```
- **Windows PowerShell 一键安装**（免管理员 NSIS 静默直装、强制 `SHA256SUMS.txt` 校验）：
  ```powershell
  irm https://lingjidan.cn/install.ps1 | iex
  ```
- **直接下载安装包（v0.6.8）**：
  - macOS Universal 双架构公证 DMG（Apple Silicon + Intel，Apple Developer ID 官方公证 0 拦截）：**23.77 MiB**（约 **23.8 MB**）
  - Windows Microsoft Store MSIX（`9MWJ1R4VJP6S` / `v0.6.7.0`，微软官方托管签名 0 蓝框直装）
  - Windows 免管理员直装 `.exe`（NSIS `currentUser`）：**9.98 MiB**（约 **10.0 MB**）
  - Windows 免安装便携 `.zip`：**9.96 MiB**（约 **10.0 MB**）

## 核心亮点（v0.6.8）

- **轻量低占用 + 透明隐私硬承诺**
  - Rust + Tauri v2 跨平台原生架构，Apple M4 Pro 实测静置主进程 CPU **2.4%**（含辅助进程合计 **8.55%**），内存 < 100 MB；
  - 100% 本地驱动敲键节奏与眼神跟随，绝不记录任何按键字符、绝不上传文件或剪贴板；遇到密码框、银行卡或验证码输入框自动闭眼防偷窥。
- **MacBook 触控板呼噜微震与弹簧摸头 + 百宝箱按需 AI 状态联动**
  - 新增 MacBook 触控板呼噜微震反馈与弹簧物理摸头手感，随本地时间自然切换海边 / 星夜氛围；
  - 百宝箱支持按需一键接入 Claude Code / Cursor / Codex 状态联动（默认关闭零负担，保持桌面主猫极简克制）。
- **敲键盘跟拍 + 9 只全局贴纸光标小动物 + 高清换猫大招**
  - 黑米（小黑猫）、花卷（三花猫）、奶盖（布偶猫）等全免费自由切换，内置纸箱顶飞、猫饼空降等高清换猫出场动画与真实拟音；
  - 内置 9 只粗白描边贴纸小动物（黑米、花卷、奶盖、橘猫、棕狗、巴哥犬、腊肠狗、小仓鼠、小灰兔）全屏跟着鼠标溜达；
  - 支持奶油白 / 抹茶拿铁 / 胡桃黑三套真实 65 机械键盘与墨镜、耳机、围巾等配饰，摸头呼噜、喂猫条、免打扰零弹窗。
- **Mac ⇄ Windows 跨屏搭子串门**
  - 两台电脑不限系统互通，一键发邀请链接即可请好友小猫跨桌面串门；
  - 支持捣蛋抢键盘一爪拍飞、互递冰美式、喂小鱼干与 15 秒双猫同频拍键互动。
- **多端养猫生态**
  - Chrome 浏览器扩展 `v1.0.0` 已上架（Edge 扩展 `0RDCKDPR7LXF` 审核中即将上线）、微信小程序「桌角有只猫」、微信免费表情包《摸摸鱼三猫日常》。

## Code Signing Policy & Build Transparency

- All official release binaries are built automatically from public source code on GitHub Actions ([`.github/workflows/release.yml`](./.github/workflows/release.yml) & [`.github/workflows/msix-store.yml`](./.github/workflows/msix-store.yml)) with published `SHA256SUMS.txt`.
- macOS Universal DMG binaries are signed with Apple Developer ID and notarized by Apple; all official mirrors (`lingjidan.cn`, `momoyu.dianmm.site`, `www.dianmm.site/momoyu`) and GitHub Release serve byte-for-byte identical DMGs matching `SHA256SUMS.txt`.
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
