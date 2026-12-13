# 摸摸鱼 Momoyu：第一性原理极低流失分发与双层安全热更新架构

> 更新日期：2026-12-13 · 适用版本：v0.4.1+

## 一、第一性原理：桌面软件转化率的四条物理定律

最终活跃率是连乘法而非加法：

`最终活猫率 = 跨端留存 × 系统信任通关率 × 单步通过率^n × 首启 3 秒爽感率`

1. **信任定律（0 和 1 的生死线）**：
   - Windows SmartScreen 与 macOS Gatekeeper 是用户的安全守门人，**只认加密信任链，不认网页文案**。
   - **2025–2026 实测现状**：即使付费购买 EV 证书也已不再自动免 SmartScreen；**Windows 唯一能零费用且瞬间实现 0 黄盾 + 0 蓝框的渠道是 Microsoft Store（`$0` 个人开发者，微软自动代签 MSIX，支持 `runFullTrust` 桌面键鼠监听）**。
   - **macOS 物理硬约束**：因桌宠必须使用全局输入监听（`CGEventTap`），Mac App Store 强制沙盒不允许上架；macOS 15 Sequoia 已取消「右键→打开」，**彻底消除 macOS 弹窗的唯一路径是 Apple Developer Program（`$99/年`）`Developer ID` 签名 + Apple 公证**。
2. **步骤衰减定律（8 步压成 1 步）**：
   - 传统散装下载（下载 → 找目录 → 解压 → 双击 → 绕蓝框 → 选语言 → 向导 → 启动）天然流失 80%+。
   - 官网接入 Microsoft Store 后，Windows 主按钮直接通过 `ms-windows-store://pdp/?productid=<ID>` / `apps.microsoft.com/detail/<ID>?mode=mini` 一键直装，将 8 步压成 1 步。
   - 独立 NSIS 安装包关闭 `displayLanguageSelector` 并置顶简体中文、`currentUser` 免管理员权限（无 UAC 弹窗），下载链路统一走上海已备案高速节点（`https://www.dianmm.site/momoyu/downloads/`）。
3. **无感邀请接力定律（消除装完即弃）**：
   - 客户端发出邀请链接统一使用 `https://lingjidan.cn/invite/#<64-hex>`。
   - 好友点击邀请页「下载」按钮时自动写入邀请链接至剪贴板；三端（macOS `Info.plist`、Windows NSIS `HKCU\Software\Classes\momoyu`、MSIX `windows.protocol`）统一注册 `momoyu://` 协议；Windows 运行中点击 `momoyu://` 通过 `pending-invite.wake` 透传至已有单实例进程。
   - 新装用户首次启动时，Rust 私有校验剪贴板是否严格匹配摸摸鱼邀请 URL（绝不向 JS 暴露普通剪贴板文本、自动跳过自己生成的邀请），3 秒弹出暖纸「收到工位搭子邀请明信片」横幅一键牵手解锁降噪耳机。
4. **装一次、管一辈子定律（双层安全热更新）**：
   - 降低安装门槛之外，更重要的是用户**只需经历一次安装**，后续新增「旅行青蛙」等玩法、猫种与界面演进全部自动静默热更。

---

## 二、双层安全热更新架构（兼顾商店 Policy 10.2.2 合规与完整前端热更）

### 运行时分流（`src-tauri/src/updater.rs` & `src-tauri/src/hot_update.rs`）

启动时通过 Windows `kernel32.dll!GetCurrentPackageFullName` 精确判断当前进程是否为 Microsoft Store MSIX 打包态（`is_msix_packaged()`）：

| 能力层 | 微软商店 MSIX 版 | 官网直装版（Mac DMG / Win NSIS） | 合规与安全保障 |
| --- | --- | --- | --- |
| **二进制更新** | 由 Microsoft Store 自动静默更新（禁用外链 `.exe` 下载） | 应用内一键检查与更新 | 100% 满足 Microsoft Store Policy 10.2.2 |
| **Layer A：内容包热更**（纯 JSON 数据：旅行青蛙明信片库、节日快捷语、活动横幅） | **启用** | **启用** | 纯数据零代码执行 + Ed25519 `verify_strict` 严格验签 |
| **Layer B：前端整包 OTA 热更**（HTML/JS/CSS 整页新玩法） | **自动禁用**（防商店拒审） | **启用** | 基于 Tauri v2 原生 `Context::set_assets` + `HotOverlayAssets<R>`，保留 `tauri://localhost` 原生 IPC |

### Layer B 四重安全与防变砖防线
1. **Ed25519 严格验签（`ed25519-dalek::verify_strict`）**：私钥仅保存在开发者本机仓库外 `~/.config/momoyu-hot-update/ed25519-private.pem`（`0600`），公钥硬编码在 `hot_update.rs`。同时校验清单信封签名与 `.tar.gz` 原始字节签名 + SHA-256。
2. **版本兼容与原生升级自动失效**：校验 `minNativeVersion` / `maxNativeVersion`；用户升级更高版本原生壳（如 `0.4.1 -> 0.5.0`）时，旧热更槽位自动作废，绝不遮蔽新版内置前端。
3. **Zip-Slip / 符号链接安全解压**：纯 Rust `flate2` + POSIX ustar 解包器拒绝任何 `..`、绝对路径、盘符、符号链接、设备节点，压缩包上限 12 MiB、解压上限 24 MiB / 512 文件。
4. **2 次未确认健康自动回滚**：热更包生效后进入 `pending_version` 待验收态；前端首屏渲染完成后调用 `hot_update_confirm_healthy` 转正；若连续 2 次启动未能健康确认，下次启动自动回滚至上一已知稳定槽位（或内置版）并拉黑坏版本。

---

## 三、热更新日常发版命令

1. **仅推送纯数据内容包（如新增「旅行青蛙」明信片故事、节日快捷语，商店版与直装版全量生效）**：
   ```bash
   node scripts/publish-hot-update.mjs --content-only --pack-version 2026.12.14.1
   ```
2. **推送完整前端新玩法热更（如新增整个「旅行青蛙」交互页，官网直装 Mac/Win 用户 2 秒无感升级）**：
   ```bash
   npm run build
   node scripts/publish-hot-update.mjs \
     --bundle-version 0.4.1-hot.1 \
     --min-native 0.4.1 \
     --notes "上线旅行青蛙明信片玩法"
   ```
3. **上传至上海主源与 EdgeOne 备用源**：
   ```bash
   scp -r dist-hot-update/* jiandian:/opt/jiandian-workspace/apps/merchant-studio-immersive/deploy/site/momoyu/hot-update/
   ```
