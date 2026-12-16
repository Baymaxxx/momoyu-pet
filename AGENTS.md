# 摸摸鱼（Momoyu）开发与验收规范

本仓库为 **摸摸鱼（Momoyu）2.0** 开源跨平台桌宠客户端，基于 [`qianyiai/KuroCat`](https://github.com/qianyiai/KuroCat) `v5.2.3`（MIT）二次开发，主线聚焦**极轻透明打字桌宠 + 宠物好友跨桌面社交**，目标分发为 **官网直下 / winget / 微软商店 + macOS / Windows 开源**。

## 核心产品与架构铁律（必须遵守）

1. **默认极简（Core Only）**：
   - 桌宠是全天挂在工作屏上的常驻伴随进程（WebView JS 堆上限 40 MiB），默认首屏体验必须永远克制清爽。
   - **默认核心仅保留 3 项**：① 桌面活猫与换猫图鉴；② 工位搭子跨桌面串门 / 牵手；③ 极简伴侣面板与「摸鱼百宝箱」入口。
   - **严禁**把非全局刚需功能（旅行玩法、番茄/喝水、桌面便签、重素材小游戏等）硬塞进默认主界面或默认首屏预加载。
2. **功能迭代一律插件化按需安装（「摸鱼百宝箱 / 道具架」）**：
   - 所有扩展玩法必须做成独立插件，**默认不开启、不占 UI、不加载 JS 代码与内存**。
   - 对外交互拒绝极客风「插件管理器」，统一用奶油暖纸绘本世界观包装为「**摸鱼百宝箱 / 给猫领小道具**」（例如领「旅行小背包」即开启猫咪去旅行，收起即一键卸载清零）。
3. **三层安全热更新与双渠道一致合规**：
   - **Layer A（纯数据内容包）**：通过 `HotContentPack.plugin_data`（按 `pluginId` 隔离的通用 JSON 槽位）下发活动/目的地/文案，Ed25519 严验签，全渠道 100% 符合 Microsoft Store Policy 10.2.2。
   - **Layer B（核心前端热修）**：仅用于修复极简核心的 Bug 与体验微调，直装版启用（2 次未报平安自动回滚），MSIX 商店版自动关闭。
   - **Layer C（按需玩法插件）**：
     - **直装版（官网 DMG / Windows 安装包 / winget）**：支持按需下载 Ed25519 签名 `plugin-<id>.tar.gz` 挂载至 `HotOverlayAssets` 的 `/plugins/<id>/` 路径，卸载即删盘清零；
     - **MSIX 微软商店版**：官方插件代码通过 Vite 动态分包（`import()` Lazy Chunk）随版本内置，默认 0 内存不加载、按需开启，内容照样走 Layer A 热更，两套渠道共用同一套前端插件协议 `MomoyuPluginModule`。
4. **核心与玩法解耦 + 通用 Cat Host API + 单插件熔断**：
   - 严禁为单个插件在核心 Rust 结构体或 IPC 中硬编码专属字段；统一复用通用原语（`plugin_kv_get/set`、桌面猫通用 Presence 外出态 `momoyu-pet-presence`、气泡提示、跨窗口事件）。
   - 插件渲染或生命周期异常必须被单插件熔断器捕获隔离并上报 `plugin_report_fault`，绝不允许拖垮桌面主猫或伴侣面板。

## 架构与隔离约定

- **好友核心模块**：Rust 侧全部位于 `src-tauri/src/social/mod.rs`，伴侣面板位于 `menu.html` + `src/companionMain.ts` + `src/companion.css`，主桌宠互动气泡位于 `src/social/petFriendStage.ts`。
- **热更新与插件底座**：Rust 侧位于 `src-tauri/src/hot_update.rs`（`HotOverlayAssets<R>` + Ed25519 验签 + 插件注册表与 KV 持久化）；前端运行时位于 `src/plugins/`（`types.ts`、`registry.ts`、`desktopPresenceBridge.ts` 及按需懒加载插件模块如 `travelFrogPlugin.ts`、`focusTimerPlugin.ts`）；签名发布脚本位于 `scripts/publish-hot-update.mjs`（私钥存放在仓库外 `~/.config/momoyu-hot-update/`）。
- **好友默认节点**：`https://www.dianmm.site/black-cat`（邀请落地页 `https://lingjidan.cn/invite/`），可通过环境变量 `MOMOYU_SOCIAL_URL` 或数据目录 `social-config.json` 指向自托管节点。
- **数据与端口去耦**：默认数据目录为 `momoyu-pet`（支持 `MOMOYU_PROFILE_DIR` 覆盖做双实例隔离测试）；保留端口改为 `27520`/`27521`，避免与原版 KuroCat 冲突。
- **包管理红线**：仓库根目录 `.npmrc` 锁定公网源 `https://registry.npmjs.org/`，严禁引入公司内网 npm 源或内部凭据。
- **macOS 单一公证包发版铁律**：官网三源与 GitHub Release 的 macOS DMG 必须为**同一份经 Xcode Cloud 公证的 Universal 包（逐字节同 SHA-256、Bundle ID `site.dianmm.momoyu`、Team `4M83399R23`）**，杜绝官网版与开源版签名不一致引发 macOS TCC「输入监控幽灵开关」。发版一律先走 CI Draft（`.github/workflows/release.yml` 已设 `draft: true`）→ 本地公证盖章 → `node scripts/sync-notarized-macos-release.mjs --tag vX.Y.Z --dmg <公证DMG> --publish` 覆盖同步并公开 → 官网三源 + GitHub Release 四源一致校验。

## 常用开发与验收命令

```bash
# 前端类型检查与打包（确认插件产物独立分包）
npm run build

# 官网构建与冷启动预算，下载源可选 momoyu-cn（默认）、shanghai、edgeone、dl
MOMOYU_DOWNLOAD_SOURCE=momoyu-cn npx --no-install vite build --config vite.landing.config.ts
node scripts/test-landing-budget.mjs
# 只改本地待发布 JSON 中已映射的 downloads/ 地址，输出文件须未创建
MOMOYU_DOWNLOAD_SOURCE=shanghai node scripts/download-sources.mjs releases/latest.json releases/latest.staged.json

# 下列浏览器验收使用 Playwright，外置安装时传 PLAYWRIGHT_MODULE 和 CHROME_BIN 绝对路径
node scripts/bench-landing.mjs dist-landing .cache/bench
node scripts/verify-landing-e2e.mjs
node scripts/run-wave2-qa-web.mjs  # 需要 PATH 中的 qa-web 或 QA_WEB_BIN
node scripts/ci-hot-update-smoke.mjs  # 测试密钥和本地回环，需 Rust

# Rust 全量单元测试（含 hot_update / plugins / social）
cd src-tauri && cargo test --lib

# 本地打包 macOS 应用
npm run tauri:build

# 生成签名内容包 / 独立插件 OTA 包
node scripts/publish-hot-update.mjs --content-only
node scripts/publish-hot-update.mjs --plugin-id travel-frog --plugin-dir dist-plugin-travel --plugin-version 1.0.0

# 双实例公网好友联机验证（隔离目录，不污染真实钥匙串）
MOMOYU_PROFILE_DIR=/tmp/momoyu-a ./src-tauri/target/release/Momoyu --friends
MOMOYU_PROFILE_DIR=/tmp/momoyu-b ./src-tauri/target/release/Momoyu --friends
```

## 开源合规红线

- 保留 `LICENSE` 中上游 `KuroCat Contributors` 的 MIT 版权声明及 `THIRD-PARTY-NOTICES.md`。
- 不恢复向上游 `kurocat.org`、`qianyi.one`、`cnb.cool/kurocat` 发出的更新或统计请求。
- 所有好友测试在公网联机验收完成后，须调用注销接口（`/account/delete`）清理临时测试账号，不留脏数据。
