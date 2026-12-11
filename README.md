# 摸摸鱼（Momoyu）

开源跨平台透明桌面打字小猫 & **跨桌面宠物好友互动伴侣**（macOS / Windows）。

> 本项目基于开源项目 [`qianyiai/KuroCat`](https://github.com/qianyiai/KuroCat)（`v5.2.3`，MIT License）二次开发，保留其极轻 Rust + Tauri v2 底座、3D/2D 渲染引擎、键鼠同步演出与输密码自动闭眼防偷窥能力，并专注打造**跨桌面宠物好友社交体验**。

## 核心特性

- **极轻桌面打字小猫**：Rust + Tauri v2 + Three.js，3D 手办与 2D 经典双引擎，实时同步键盘与鼠标操作，输密码自动闭眼防偷窥，支持点击穿透与多屏置顶。
- **跨桌面宠物好友社交**：
  - 打开即生成本机匿名宠物 ID，凭证加密保存在系统钥匙串（macOS Keychain）或 DPAPI（Windows），无需注册手机号或邮箱；
  - 支持按宠物 ID 申请好友，或生成 7 天单次有效邀请链接（支持 `momoyu://` 与 `blackcatpet://` 协议唤起）；
  - 好友 1v1 轻聊 + 离线补收 + **隔空互动（👋 招手、🐾 击掌、🐟 送小鱼干）**，直接触发对方桌面 3D/2D 小猫演出并在猫头顶弹出互动气泡；
  - 完整的防打扰与隐私保护：全局免打扰、单好友静音、输密码时自动静默、删除、拉黑、举报与一键永久注销账号。
- **官网直下与双平台开源**：通过 GitHub Actions 自动构建 macOS DMG 与 Windows NSIS 安装包，支持官网直下与自托管好友节点（通过 `MOMOYU_SOCIAL_URL` 或 `social-config.json` 配置）。

## 本地开发与构建

环境要求：Node.js 20+、Rust stable（`rustc` / `cargo`）。

```bash
npm install
npm run build
npm run tauri:build
```

## 开源协议与致谢

本项目采用 [MIT License](./LICENSE) 开源，详见 [THIRD-PARTY-NOTICES.md](./THIRD-PARTY-NOTICES.md)。
