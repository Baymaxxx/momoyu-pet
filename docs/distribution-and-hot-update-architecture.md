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
   - 官网已接入 Microsoft Store（Product ID `9MWJ1R4VJP6S`，`v0.6.7.0` 已正式过审上架），Windows 主入口通过 `https://apps.microsoft.com/detail/9MWJ1R4VJP6S` / `ms-windows-store://pdp/?productid=9MWJ1R4VJP6S` / `winget install 9MWJ1R4VJP6S` 零 SmartScreen 蓝框直装，将 8 步压成 1 步；同时提供 Scoop（`Baymaxxx/scoop-momoyu`，`v0.6.7` 已上线），Winget 社区源 `MomoyuStudio.Momoyu`（PR `#519476`）保留待合并口径。
   - 独立 NSIS 安装包关闭 `displayLanguageSelector` 并置顶简体中文、`currentUser` 免管理员权限（无 UAC 弹窗），下载链路统一走摸摸鱼默认节点（`https://momoyu.dianmm.site/downloads/`）。
3. **无感邀请接力定律（消除装完即弃）**：
   - 客户端发出邀请链接统一使用 `https://momoyu.dianmm.site/invite/#<64-hex>`。 保留 `lingjidan.cn` 官网及历史邀请兼容。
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

## 三、热更新本地签发与验收

以下命令只写本地产物。生产签发使用仓库外的 Ed25519 私钥。默认目录为 `dist-hot-update/`，也可用 `MOMOYU_HOT_OUTPUT_DIR` 指向独立目录。请保留现有清单，熔断记录从已验签的本地清单继承。

1. 单独生成 Layer A 数据和 Layer C 目录。此命令保留现有 Layer B 清单。

   ```bash
   node scripts/publish-hot-update.mjs --content-only --pack-version 2026.12.14.1
   ```

2. 全量构建并验证 Layer B。需要 Node 20、系统 tar、Cargo 和含发布历史的 Git 仓库。测试只用内存中的临时密钥。

   ```bash
   npm ci
   export MOMOYU_HOT_BUNDLE_VERSION=0.6.3-hot.1
   npm run build
   node scripts/test-hot-update-pack.mjs
   node --test scripts/test-hot-update-pipeline.mjs
   npm install --no-save --ignore-scripts --no-audit --no-fund playwright@1.65.2
   npx --no-install playwright install chromium --only-shell
   node scripts/ci-hot-update-smoke.mjs
   ```

   烟雾脚本从 Git 读取 v0.6.2 和 v0.6.3 共用的 Rust 源码对象，在临时目录编译验签、解包及槽位逻辑。Chromium 从解包目录加载两个页面，使用模拟 IPC 验证健康确认和退出操作。正式壳固定了清单地址和公钥，无法用本地 HTTP 源执行整机双启动。

3. 签发核心热修。默认生成 `manifest-canary.json` 和带哈希的完整归档。可用 `--primary shanghai` 调换主备顺序。每次内容变动须使用新版本号，旧壳会跳过已激活或已暂存的相同版本。

   ```bash
   node scripts/publish-hot-update.mjs --channel canary --primary edgeone \
     --bundle-version "$MOMOYU_HOT_BUNDLE_VERSION" --min-native 0.6.2 --max-native 0.6.3
   ```

4. 验收后执行 `node scripts/publish-hot-update.mjs --promote-canary`。脚本复验清单签名、包签名、长度和 SHA-256，原样替换 `manifest.json`。显式 `--channel stable` 可直接签发。发布时只同步目标归档和对应清单，先验证两源归档可用，最后更新清单。旧壳仅读取 `manifest.json`，Canary 需要支持该通道的测试客户端。

5. 紧急停发可用 `node scripts/publish-hot-update.mjs --channel stable --disable-versions 0.6.3-hot.1`。多个版本用逗号分隔。若包含当前版本，脚本同时清空下载地址和包签名等字段。v0.6.2 和 v0.6.3 忽略 `disabledVersions`，只能阻止后续下载。已经挂载或暂存的坏包仍需发布新版本修复。

---

## 四、正式发版收口清单（v0.6.8+：四源一致 + GitHub Release 归因 + Homebrew Tap 同步）

正式版本（v0.6.8+）从合并 `origin/main` 到对外放量，必须按顺序完成以下四步收口，缺一不可：

1. **发版基线与公开仓安全门禁**：
   - 在已推送到 `origin/main` 的干净工作树上执行 `npm run check:release-base` 与 `node --test scripts/test-sync-notarized-macos-release.mjs scripts/test-release-attribution-and-homebrew.mjs`。
2. **推送版本标签生成 GitHub Draft Release（`gh_release` 归因闭环）**：
   - 推送 `vX.Y.Z` tag 触发 `.github/workflows/release.yml`（`draft: true`）。
   - 工作流会自动生成 `artifacts/SHA256SUMS.txt` 与 `release-body.md`：顶部主下载引导指向 `https://lingjidan.cn/?src=gh_release#get`（备用加速镜像 `https://momoyu.dianmm.site/?src=gh_release#get`，自动识别系统 + 国内加速节点更快），同时保留下方 GitHub Release Assets 附件直链说明、`brew install --cask Baymaxxx/tap/momoyu` 及带更新标记的 `SHA256SUMS.txt` SHA-256 校验区块。
3. **同步单一公证 macOS Universal DMG、公开 Release 并同步 `Baymaxxx/homebrew-tap`**：
   - 先干跑核对即将写入的 `SHA256SUMS.txt` 与 `Casks/momoyu.rb`：
     ```bash
     node scripts/sync-notarized-macos-release.mjs \
       --tag vX.Y.Z \
       --dmg /path/to/Momoyu_X.Y.Z_macos.dmg \
       --publish \
       --sync-homebrew-tap \
       --dry-run
     ```
   - 确认无误后去掉 `--dry-run` 正式执行：脚本会验签/打包 `.app.tar.gz`、覆盖上传公证 DMG + `SHA256SUMS.txt`、自动刷新 GitHub Release 正文中 `<!-- momoyu:sha256sums:start -->` 区块并公开 Draft，随后把最新 `version` 与 `sha256` 同步至 `Baymaxxx/homebrew-tap` 的 `Casks/momoyu.rb` 并完成远端回读校验。
   - 如需单独渲染、核验或同步 `Casks/momoyu.rb`，可使用纯辅助脚本：
     ```bash
     # 干跑渲染并交叉核对 SHA256SUMS.txt
     node scripts/render-homebrew-cask.mjs --tag vX.Y.Z --dmg /path/to/Momoyu_X.Y.Z_macos.dmg --verify-sums /path/to/SHA256SUMS.txt
     # 核验已有本地 Casks/momoyu.rb
     node scripts/render-homebrew-cask.mjs --tag vX.Y.Z --sums /path/to/SHA256SUMS.txt --check /path/to/Casks/momoyu.rb
     # 显式同步远端 Baymaxxx/homebrew-tap（含回读验真）
     node scripts/render-homebrew-cask.mjs --tag vX.Y.Z --dmg /path/to/Momoyu_X.Y.Z_macos.dmg --verify-sums /path/to/SHA256SUMS.txt --sync-tap
     ```
4. **四源一致 + Homebrew Tap 双核收口**：
   - 核验官网三源与 GitHub Release 的 `Momoyu_X.Y.Z_universal.dmg` 逐字节同 SHA-256；
   - 双核 `Baymaxxx/homebrew-tap` 的 `Casks/momoyu.rb` 中 `version`、`sha256` 与 GitHub Release `SHA256SUMS.txt` 中 `Momoyu_X.Y.Z_universal.dmg` 完全一致（且 `homepage` 保持 `https://lingjidan.cn/?src=homebrew`）。

### EdgeOne 静态缓存头规范（`momoyu-web/static/edgeone.json`）与日志推送边界

- **声明式纠偏**：`momoyu.dianmm.site` 与 `lingjidan.cn` 由腾讯云 EdgeOne Makers 项目 `momoyu-cn` 托管，官网构建（`vite.landing.config.ts`）会自动把 `momoyu-web/static/edgeone.json` 拷贝至 `dist-landing/edgeone.json` 随部署生效（每条 `source` 规则最多只允许 1 个 `*`）：
  - **7 个易变清单与校验文件**（`/hot-update/manifest.json`、`/hot-update/manifest-canary.json`、`/hot-update/content-pack.json`、`/hot-update/plugins-catalog.json`、`/releases/latest.json`、`/downloads/SHA256SUMS.txt`、`/fx-packs/v1/fx-catalog.v1.json`）统一在 `"headers"` 设为 `Cache-Control: no-cache, must-revalidate` 且在 `"caches"` 设 `"cacheTtl": 0`，避免平台默认 1 年缓存导致客户端读到过期清单。
  - **5 类不可变带版本号/哈希安装包**（`/downloads/*.dmg`、`/downloads/*.zip`、`/downloads/*.exe`、`/downloads/*.tar.gz`、`/hot-update/*.tar.gz`）统一设为 `Cache-Control: public, max-age=2592000, immutable`（30 天强缓存），避免平台默认 `max-age=0` 造成重复回源。
  - 完整保留 `/fx-packs/*` 与 `/fx-packs/v1/assets/*` 的 CORS 响应头。
- **日志推送边界**：`edgeone.json` 仅控制边缘响应头、缓存 TTL 与静态路由行为；EdgeOne 实时访问日志推送（如投递至 CLS / COS / 自定义端点以分析下载/热更命中率）属于腾讯云 EdgeOne 控制台侧能力，无法通过仓库内 `edgeone.json` 声明开启，需在控制台按合规与成本策略单独配置。
