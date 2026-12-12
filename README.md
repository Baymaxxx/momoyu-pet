# 摸摸鱼（Momoyu） v0.4.0

开源跨平台透明桌面宠物 & **奶油暖纸绘本 · 跨桌面双猫社交伴侣**（macOS / Windows）。

- **正式官网 & 零下载 5 秒活猫试玩**：[https://lingjidan.cn/](https://lingjidan.cn/)（国内镜像：[dianmm.site/momoyu/](https://www.dianmm.site/momoyu/)）
- **隐私政策**：[PRIVACY.md](./PRIVACY.md) · [https://lingjidan.cn/privacy/](https://lingjidan.cn/privacy/)
- **开源协议**：MIT License（基于 [`qianyiai/KuroCat`](https://github.com/qianyiai/KuroCat) `v5.2.3` MIT 演进，详见 [THIRD-PARTY-NOTICES.md](./THIRD-PARTY-NOTICES.md)）

## 核心亮点（v0.4.0 奶油暖纸绘本）

- **修长活眼 2D 原生引擎 + 三套真实 65 机械键盘**
  - Rust + Tauri v2 极轻量桌面端（Windows ~4.5 MB / macOS ~6.8 MB），低内存低功耗；
  - 6 款常驻猫种 + 2 款双线解锁隐藏猫种（招财金渐层、樱花奶糕猫），支持奶油白 / 深空黑 / 抹茶拿铁三套真实 65 键盘、降噪头戴耳机、琥珀小墨镜、动态金皇冠与 4 字项圈刻字；
  - 全局键鼠同步拍键、3D 飞键帽、尾巴帮打、摸头眯眼呼噜、晃鼠波霸大眼、喂猫条、免打扰淡金弯月与密码框防偷窥闭眼。
- **双向镜像跨桌面串门 & 桌面灵动胶囊**
  - **发起方双猫镜像实况**：你派小猫去搭子桌面捣蛋/送小鱼干/递冰美式/放烟花时，自家桌面传送框与串门房小剧场实时请出对方真品种猫回演反应，送达即翻绿回执；
  - **直点来访猫一爪拍飞反击** + **离座/免打扰未读小鱼干一键补播**；
  - **桌面悬停灵动胶囊**：0 次右键直达戳搭子 / 换猫 / 串门，支持原地修改搭子备注跨窗口同步；
  - **摸鱼集章册 · 双线 9 档免费解锁**：邀搭子（1/2/3/5 位）与互动值（30/80/180/360/666 分）免费解锁全套限定外观与招式，零氪金；
  - **工位轻陪伴**：零隐私本地敲键节律自动推导状态、25m 番茄专注 / 45m 喝水提醒、900×1200 暖纸明信片与周五周报 PNG 一键出图、免注册「小猫护照」换机备份码。

## Code Signing Policy & Build Transparency

- All official release binaries are built automatically from public source code on GitHub Actions ([`.github/workflows/release.yml`](./.github/workflows/release.yml) & [`.github/workflows/msix-store.yml`](./.github/workflows/msix-store.yml)) with published `SHA256SUMS.txt`.
- Free Windows open-source code signing is planned/provided via **SignPath.io**, certificate by **SignPath Foundation** (review & approval restricted to repository maintainers with MFA enabled).
- Microsoft Store MSIX packages are built cleanly from source and signed directly by Microsoft Store upon submission.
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

构建官网落地页（含 `/invite/` 与 `/privacy/`）：

```bash
npx vite build --config vite.landing.config.ts
```

Windows 实机 OpenSSH 自动化自测（替代向日葵盲点）：

```bash
# 先在 Windows 10 管理员 PowerShell 运行 scripts/win10-enable-ssh.ps1 配通 ssh win10
./scripts/win-qa.sh verify
```
