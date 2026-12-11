# 摸摸鱼（Momoyu）开发与验收规范

本仓库为 **摸摸鱼（Momoyu）2.0** 开源跨平台桌宠客户端，基于 [`qianyiai/KuroCat`](https://github.com/qianyiai/KuroCat) `v5.2.3`（MIT）二次开发，主线聚焦**极轻透明打字桌宠 + 宠物好友跨桌面社交**，目标分发为 **官网直下 + macOS / Windows 开源**。

## 架构与隔离约定

- **好友核心模块**：Rust 侧全部位于 `src-tauri/src/social/mod.rs`，前端副窗位于 `friends.html` + `src/social/friendsMain.ts` + `src/social/friends.css`，主桌宠互动气泡位于 `src/social/petFriendStage.ts`。
- **好友默认节点**：`https://www.dianmm.site/black-cat`（邀请落地页 `https://www.dianmm.site/black-cat/invite/`），可通过环境变量 `MOMOYU_SOCIAL_URL` 或数据目录 `social-config.json` 指向自托管节点。
- **数据与端口去耦**：默认数据目录为 `momoyu-pet`（支持 `MOMOYU_PROFILE_DIR` 覆盖做双实例隔离测试）；保留端口改为 `27520`/`27521`，避免与原版 KuroCat 冲突。
- **包管理红线**：仓库根目录 `.npmrc` 锁定公网源 `https://registry.npmjs.org/`，严禁引入公司内网 npm 源或内部凭据。

## 常用开发与验收命令

```bash
# 前端类型检查与打包
npm run build

# Rust 好友模块单元测试
cd src-tauri && cargo test --lib social

# 本地打包 macOS 应用
npm run tauri:build

# 双实例公网好友联机验证（隔离目录，不污染真实钥匙串）
MOMOYU_PROFILE_DIR=/tmp/momoyu-a ./src-tauri/target/release/Momoyu --friends
MOMOYU_PROFILE_DIR=/tmp/momoyu-b ./src-tauri/target/release/Momoyu --friends
```

## 开源合规红线

- 保留 `LICENSE` 中上游 `KuroCat Contributors` 的 MIT 版权声明及 `THIRD-PARTY-NOTICES.md`。
- 不恢复向上游 `kurocat.org`、`qianyi.one`、`cnb.cool/kurocat` 发出的更新或统计请求。
- 所有好友测试在公网联机验收完成后，须调用注销接口（`/account/delete`）清理临时测试账号，不留脏数据。
