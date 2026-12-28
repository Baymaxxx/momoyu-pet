# 摸摸鱼 Momoyu — 微软商店（$0）+ SignPath 开源签名（$0）零弹窗发布手册

> 目标：让 Windows 用户通过官网或微软商店安装摸摸鱼时 **0 黄盾、0 蓝框、自动静默更新**。
>
> **线上实核状态（2026-12-28）**：
> - **Microsoft Store（`9MWJ1R4VJP6S`）**：已正式过审上架 `v0.6.7.0`（Partner Center 状态 `In Microsoft Store`，Submission 3，主包 `Momoyu_0.6.7.0_x64_store.msix`）。可通过 [apps.microsoft.com/detail/9MWJ1R4VJP6S](https://apps.microsoft.com/detail/9MWJ1R4VJP6S)、`ms-windows-store://pdp/?productid=9MWJ1R4VJP6S` 或 `winget install 9MWJ1R4VJP6S` 零 SmartScreen 蓝框直装。
> - **Scoop（`Baymaxxx/scoop-momoyu`）**：已在线生效 `v0.6.7`（`scoop bucket add momoyu https://github.com/Baymaxxx/scoop-momoyu && scoop install momoyu/momoyu`）。
> - **Winget 社区源（`MomoyuStudio.Momoyu` 0.6.7，PR `#519476`）**：仍在微软人工复核待合并中。

---

## 一、首选主线：免费上架 Microsoft Store（个人开发者 `$0`，零信用卡）

### 1. 开通个人开发者账号（你本人 3 分钟完成）
1. 打开官方免费新入口：[https://storedeveloper.microsoft.com/](https://storedeveloper.microsoft.com/)（勿走旧 Partner Center 入口，旧入口仍可能显示 $19 收费页）。
2. 点 **Get started for free** → 选 **Individual developer (free)** → 登录你的个人微软账号（MSA）。
3. 手机扫二维码拍摄身份证件 + 自拍认证（几分钟内过审）。
4. 过审进入 Partner Center → **Apps and games** → **New product** → 保留应用名称（建议：`摸摸鱼 Momoyu` 或 `Momoyu Desktop Pet`）。

### 2. 取 3 个字段填给 GitHub Actions 一键出 `.msix`
在 Partner Center 左侧 **Product management → Product Identity** 复制这 3 个值：
- `Package/Identity/Name`
- `Package/Identity/Publisher`（形如 `CN=XXXXXXXX-XXXX-XXXX-XXXX-XXXXXXXXXXXX`）
- `Package/Properties/PublisherDisplayName`

到 GitHub 仓库 → **Actions → Build Microsoft Store MSIX → Run workflow**，填入上述 3 个值与版本号 `0.4.0.0`，3 分钟产出 `Momoyu_0.4.0.0_x64_store.msix`，直接上传到 Partner Center 提交审核即可（**无需自备商业代码签名证书，微软商店自动托管签名**）。

### 3. 可直接复制的商店提交文案
- **应用名称**：`摸摸鱼 Momoyu`
- **一句话简介**：奶油暖纸绘本跨桌面双猫社交伴侣，让工位搭子的小猫钻到你的桌面上实时敲键盘、捣蛋投喂。
- **隐私政策链接**：`https://lingjidan.cn/privacy/`
- **开源项目地址**：`https://github.com/Baymaxxx/momoyu-pet`
- **`runFullTrust` 权限说明（审核必填，直接粘贴英文）**：
  > Momoyu is a lightweight open-source (MIT) Tauri v2 desktop pet companion. It requires `runFullTrust` solely to render an always-on-top transparent desktop overlay window and observe local keyboard/mouse activity cadence to animate the cat's paws and gaze in real time. No keystroke text, clipboard contents, or screen captures are ever logged or transmitted. Full source code is publicly auditable at https://github.com/Baymaxxx/momoyu-pet and privacy policy is published at https://lingjidan.cn/privacy/.

---

## 二、并行路线：SignPath Foundation（$0 免费开源代码签名，消除官网直下 `.exe` 警告）

已满足的前置条件（本仓库全部已就位）：
- 公开 MIT 开源仓库：[https://github.com/Baymaxxx/momoyu-pet](https://github.com/Baymaxxx/momoyu-pet)
- 隐私政策：[PRIVACY.md](../PRIVACY.md) 与 [https://lingjidan.cn/privacy/](https://lingjidan.cn/privacy/)
- 代码签名声明与透明构建策略：已写入 [README.md](../README.md)

### 申请入口与直接可粘贴英文文案
- 申请入口：[https://signpath.org/](https://signpath.org/)（点击首页 Free Code Signing for Open Source / Apply，GitHub 账号须开启 2FA）
- **Project Description（直接粘贴）**：
  > Momoyu (摸摸鱼) is a free, MIT-licensed cross-platform desktop pet companion built with Rust and Tauri v2 for macOS and Windows. It renders an expressive 2D illustrated cat that reacts to typing cadence locally (without logging any keystrokes) and supports optional peer-to-peer cross-desktop friend visits. All release binaries are built reproducibly via GitHub Actions.
- **Privacy / Security Policy URL**：`https://lingjidan.cn/privacy/`
- **Repository URL**：`https://github.com/Baymaxxx/momoyu-pet`

---

## 三、即刻加速：提交当前 `v0.4.0` 到微软安全中心开发者白名单（免费，24–48h 生效）

- 入口：[https://www.microsoft.com/en-us/wdsi/filesubmission](https://www.microsoft.com/en-us/wdsi/filesubmission)
- 选择 **Software developer** → 登录微软账号 → 上传 [Momoyu_0.4.0_x64-setup.exe](https://www.dianmm.site/momoyu/downloads/Momoyu_0.4.0_x64-setup.exe)
- Product 选 **Microsoft Defender SmartScreen** → 选 **Incorrectly detected as PUA / Uncommon download** → 附 GitHub 仓库链接 `https://github.com/Baymaxxx/momoyu-pet` 提交。
