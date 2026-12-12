# 摸摸鱼（Momoyu） v0.3.0

开源跨平台透明桌面宠物 & **真·双猫跨桌面好友串门伴侣**（macOS / Windows）。

- **在线活猫试玩 & 官网直下**：[https://www.dianmm.site/momoyu/](https://www.dianmm.site/momoyu/)
- **开源协议**：MIT License（基于 [`qianyiai/KuroCat`](https://github.com/qianyiai/KuroCat) `v5.2.3` MIT 演进，详见 [THIRD-PARTY-NOTICES.md](./THIRD-PARTY-NOTICES.md)）

## 核心亮点

- **修长活眼 2D 原生引擎（默认布偶猫 + 白色 65 键盘）**
  - Rust + Tauri v2 极轻量桌面端（安装包仅 ~7 MB），低内存低功耗；
  - 6 款原生猫种一键切换（布偶猫、小黑猫、三花猫、大橘猫、奶牛猫、暹罗猫），支持菜单内实时调节「身材瘦身 / 眼神灵动度 / 肢体转头活度」；
  - 实时同步全局键鼠、3D 飞键帽、尾巴帮打、摸头眯眼呼噜、晃鼠波霸大眼、喂猫条与输密码自动闭眼防偷窥。
- **Apple 3.0 极简架构：桌面悬停灵动胶囊 + 统一 336px 伴侣面板**
  - **0 次右键桌面入口**：鼠标轻停猫咪下方浮出毛玻璃灵动胶囊（`戳搭子 | 换猫 | 串门`），1 秒直达核心互动；
  - **二合一苹果轻面板**：合并右键菜单与好友窗口为统一 `336×516` 苹果面板（支持浅色 Sequoia / 深色琉璃自动跟随与手动切换、图钉常驻），顶部仅保留 **`🐾 好友 | 🐱 换猫`** 两栏，系统开关收敛至右上角 `⚙️`（仅留 6 项高频）；
  - **可视化 3×2 换猫画廊**：6 款猫种立绘卡片所见即所得，1 击秒换并自动同步云端外观，下方支持「修长 / 幼猫 / 圆润」、键盘配色与 5 色小项圈；
  - **活人感好友玩法与反击闭环**：支持切换/查看实时摸鱼状态、今日互串次数、4 大高戏精互动（探头抓包 / 抢键捣蛋 / 同频摸鱼 / 投喂贴贴）、桌面气泡悄悄话与来访即时反击按钮。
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
