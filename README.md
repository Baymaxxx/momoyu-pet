# 摸摸鱼（Momoyu） v0.2.1

开源跨平台透明桌面宠物 & **真·双猫跨桌面好友串门伴侣**（macOS / Windows）。

- **在线活猫试玩 & 官网直下**：[https://www.dianmm.site/momoyu/](https://www.dianmm.site/momoyu/)
- **开源协议**：MIT License（基于 [`qianyiai/KuroCat`](https://github.com/qianyiai/KuroCat) `v5.2.3` MIT 演进，详见 [THIRD-PARTY-NOTICES.md](./THIRD-PARTY-NOTICES.md)）

## 核心亮点

- **修长活眼 2D 原生引擎（默认布偶猫 + 白色 65 键盘）**
  - Rust + Tauri v2 极轻量桌面端（安装包仅 ~7 MB），低内存低功耗；
  - 6 款原生猫种一键切换（布偶猫、小黑猫、三花猫、大橘猫、奶牛猫、暹罗猫），支持菜单内实时调节「身材瘦身 / 眼神灵动度 / 肢体转头活度」；
  - 实时同步全局键鼠、3D 飞键帽、尾巴帮打、摸头眯眼呼噜、晃鼠波霸大眼、喂猫条与输密码自动闭眼防偷窥。
- **Apple 原生风格双态界面（macOS Sequoia 浅色毛玻璃 + Pro 暗夜琉璃）**
  - 右键悬浮菜单与好友分栏窗口全面对齐 Apple HIG，自动跟随系统浅色/深色外观（并支持在系统设置中手动切换 `自动 / 浅色 / 深色`）；
  - 右键菜单直出在线好友快捷串门（一键「偷瞄 / 捣蛋」），发起互动时本机小猫同步演绎发送动画、粒子与聊天气泡，并自动同步真实猫种到好友端。
- **真·双猫跨桌面好友串门**
  - 打开即生成本机匿名宠物 ID（macOS Keychain / Windows DPAPI 加密存储，无需手机号或邮箱）；
  - 好友小猫按 TA 的真实猫种直接钻到你的桌面同框演出：**👀 屏边偷瞄 / 😈 抢键捣蛋 / ⚡ 同频摸鱼 / 🐾 隔空击掌 / 🐟 叼小鱼干贴贴留爪印 / 👋 串门招手**；
  - 后端基于 PostgreSQL `LISTEN/NOTIFY` 长连接推送（毫秒级抵达），支持一键「开会免打扰」与单好友静音；
  - 支持 `momoyu://invite?token=...` 深度链接与 `https://www.dianmm.site/momoyu/invite/#...` 网页邀请直连。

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

构建官网落地页：

```bash
npx vite build --config vite.landing.config.ts
```
