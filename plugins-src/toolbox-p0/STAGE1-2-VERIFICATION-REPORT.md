# 摸摸鱼百宝箱 P0 双尖刀（压图 + PDF）底座审计、引擎与 UI 预验收报告

> 日期：2026-12-13  
> 负责：个人研发（Orca Item #33）  
> 工作区：`/Users/zhongshuai/Documents/ChatGPT/momoyu-pet/plugins-src/toolbox-p0/`  
> 独立 Layer C 产物：
> - `/Users/zhongshuai/Documents/ChatGPT/momoyu-pet/plugins-src/cat-image-studio/`（猫爪压图工坊）
> - `/Users/zhongshuai/Documents/ChatGPT/momoyu-pet/plugins-src/paper-pdf-workshop/`（暖纸 PDF 小作坊）
>
> **生产红线声明**：严守红线，**本次仅本地构建与 Ed25519 本地验签，未向上海 CDN / EdgeOne / GitHub Release 推送任何线上产物**；且完全隔离于 `plugins-src/` 内，未触碰正在推进中的 Item #30（v0.6.0 三栏重构）核心文件。

---

## 一、依赖 License 严审结果（21 / 21 PASS · 0 GPL/AGPL 污染）

执行脚本：`cd plugins-src/toolbox-p0 && npm run audit:licenses`  
完整 JSON 报告：[license-audit-report.json](file:///Users/zhongshuai/Documents/ChatGPT/momoyu-pet/plugins-src/toolbox-p0/license-audit-report.json)

- **扫描范围**：`package-lock.json` 与 `node_modules` 全量 **一级直接依赖（4 个）+ 多级传递依赖（17 个）= 21 个包**，逐包校验 SPDX 字段与根目录 `LICENSE` 正文，强拦截 GPL / AGPL / LGPL / SSPL / BUSL / MPL。
- **直接依赖清单**：
  1. `upng-js@2.1.0` — `MIT`（传递依赖 `pako@1.0.11` `MIT AND Zlib`）：实现 TinyPNG 级离线 PNG 调色板量化压缩（实测缩减 56%～75%）。
  2. `@jsquash/webp@1.5.0` — `Apache-2.0`（传递依赖 `wasm-feature-detect` `Apache-2.0`，底层 `libwebp` 为 `BSD-3-Clause`）：仅提取 `webp_enc.wasm`（275 KiB）作为 macOS WKWebView 真 WebP 编码兜底。
  3. `pdf-lib@1.17.1` — `MIT`（传递依赖 `@pdf-lib/standard-fonts` `MIT`、`@pdf-lib/upng` `MIT`、`pako` `MIT AND Zlib`、`tslib` `0BSD`）：纯离线 PDF 合并、重排、拆页、图转 PDF、发票 2合1/4合1 虚线拼版与水印叠层。
  4. `pdfjs-dist@4.10.38` — `Apache-2.0`（可选测试依赖 `@napi-rs/canvas*` 全部 `MIT`，不打进插件包）：纯离线 PDF 缩略页渐进渲染与 PDF 转高清图片/长图，附 5 个必需简体中文 `.bcmap`。

---

## 二、包体与底座兼容性核查结论

执行脚本：`cd plugins-src/toolbox-p0 && npm run build:plugins`  
完整 JSON 报告：[bundle-size-report.json](file:///Users/zhongshuai/Documents/ChatGPT/momoyu-pet/plugins-src/toolbox-p0/bundle-size-report.json)

### 2.1 包体与 Ed25519 本地验签（均远低于 1.5 MiB 目标与 4 MiB / 8 MiB 硬上限）

| 插件 ID | 文件数 | 解压体积 | `.tar.gz` 体积 | `<= 1.5 MiB` 目标 | `<= 8 MiB` 解压上限 | Ed25519 本地验签 |
| --- | ---: | ---: | ---: | :---: | :---: | --- |
| `cat-image-studio` | 2 | 431.0 KiB | **160.3 KiB (0.157 MiB)** | PASS（占 10.5%） | PASS | VERIFIED (`b6bc703e6b8c7980…`) |
| `paper-pdf-workshop` | 8 | 2427.1 KiB | **840.4 KiB (0.821 MiB)** | PASS（占 54.7%） | PASS | VERIFIED (`58333f04fd4d42ef…`) |

### 2.2 底座兼容性源码实查（`hot_update.rs` / `tauri 2.12.7` / `wry 0.57.3`）

1. **`HotOverlayAssets` `.wasm` MIME：0 改壳原生 PASS**
   - 核查 `tauri-2.12.7/src/manager/mod.rs:446` + `tauri-utils-2.10.4/src/mime_type.rs:111-123, 222`：Tauri 对所有 `Assets::get` 返回字节自动运行 `MimeType::parse(&bytes, &path)`，`.js`/`.mjs` 按扩展名返 `text/javascript`，`.wasm` 按 `\0asm\x01\0\0\0` 魔数自动返 **`application/wasm`**。
2. **Web Worker 双渠道加载：0 改壳原生 PASS**
   - `tauri.conf.json` 中 `csp: null`；两个插件的 `imageWorker` 与 `pdfWorker` 均打成 classic IIFE 内联 Blob Worker（`new Worker(URL.createObjectURL(blob))`），同时 `pdf.js` Worker 启动后缓存为本地 Blob URL，兼容 Layer C OTA（`/plugins/<id>/index.js?v=...`）、MSIX Vite Lazy Chunk、macOS 10.15+ WKWebView、Windows WebView2 及完全断网态。
3. **跨端兼容细节发现与极小可选底层增强评估**：
   - **已 0 改壳插件内解决 3 项**：
     - `copyOrDownloadBlob`（`src/social/posterGenerator.ts:472`）会优先把 PNG 写入剪贴板而非落盘且不支持批量导出 → 插件内置直接下载 + 零依赖纯 JS UTF-8 `ZIP-STORE` 打包（多图/多页拆分一键下 1 个 `.zip`）+ 独立「复制图片」按钮。
     - macOS WKWebView `canvas.toBlob('image/webp')` 静默回退 PNG → 运行时探测魔数，Windows WebView2 走 0 开销原生，macOS 自动切 `@jsquash/webp` WASM 编码真 WebP。
     - 打开系统文件选择器可能触发 `menu` 窗失焦自动隐藏 → 复用 v0.5.0 已有 `set_companion_pinned` IPC 在选文件/工作台态自动钉住窗口，退出即还原。
   - **建议随 v0.6.0（Item #30 收口后）顺带加 2 行 Rust 原语（非阻塞 Layer C 验收，但可显著提升原生手感）**：
     1. `src-tauri/src/lib.rs:2722` `menu` 窗口加 `.on_download(|_, _| true)`：实查 `wry-0.57.3/src/wkwebview/navigation.rs:87-93` 发现 macOS WKWebView 无 `on_download` 时会 cancel `<a download>`，加此 1 行后 macOS 可像 Windows WebView2 一样零弹窗直接落盘 `~/Downloads`。
     2. `menu` 窗口加 `.disable_drag_drop_handler()`：实查 `tauri-2.12.7/src/webview/mod.rs:1050`，加此 1 行后 Windows WebView2 原生 HTML5 拖拽文件（`dataTransfer.files`）开箱即用（当前 v0.5.0 下点击选文件与 `Ctrl/Cmd+V` 粘贴 100% 可用）。

---

## 三、功能对齐（设计总监规范 + 内容编导 4 项一秒爽点全量合入）

- **猫爪压图工坊（`cat-image-studio`）**：
  - `压图`：批量压图 + **「200KB 过审」二分逼近（安全锁定 `<= 194 KiB`）** + 均衡/高保真/极轻预设 + 暖绿「立省 XX%」对比条 + 诚实暖金兜底提示；
  - `转格式`：WebP / JPG（自动纯白补透明底）/ PNG（UPNG 调色板量化）；
  - `拼长图`：竖向长图 / 横向拼接 / 九宫格切图（3×3 打包 ZIP）+ **「证件正反 A4」**（支持一键勾选「顺手套不遮字水印」与「顺手压进 200KB」），实时所见即所得预览画布 + 缩略序条移位；
  - `加水印`：**不遮字合规轻透斜铺**（23% 透明度 + 宽行距）+ 居中印章 + 3 句一键话术（入职/租房/业务）+ 带日期开关 + 实时预览画布。
- **暖纸 PDF 小作坊（`paper-pdf-workshop`，严守 0 PDF 转 Word 红线）**：
  - `合 PDF`：3 列暖纸渐进缩略页网格（2× 高清）+ HTML5 跨文档拖拽排序 + `← → ↻ ×` 微钮 + **「逐页合并 / 发票 2合1 / 发票 4合1」**（自动 A4 拼版并绘 `0.5pt` 浅灰虚线裁切线）；
  - `拆页`：3 列可点击缩略页网格 + 奇数页/偶数页/前 3 页/全选 + 页码范围解析（`1-3, 5`）+ 提取选中页 / 每页单独拆出（打包 ZIP）；
  - `图转 PDF`：3 列图片网格 + A4 居中留白 / **证件正反 A4（单页 A4）** / 适应原图；
  - `转图/水印`：PDF 转高清长图 / 逐页打包图片 + PDF 中文防盗水印（透明 PNG XObject 叠层，0 中文字体体积、保留原 PDF 文字可选，首页实时预览）。
- **双插件断网自证微状态**：监听 `online`/`offline` 事件，断网瞬间顶栏绿章自动从「纯本地 · 零上传」切换为「**已断网 · 照常可用**」（自定义 11px 矢量小锁，0 系统 emoji）。

---

## 四、实测与质检证据

1. **单测与边界压测（14 / 14 PASS，`npm test`，耗时 3.94s）**：
   - 20 张 `1280×960` PNG + 1 张坏图混合批压（20 张全绿 + 1 张优雅隔离 + 20 文件 ZIP CRC32 验通）；
   - `200KB 过审` 二分寻优实测把 `>350KB` 高熵噪点图精准压至 `<=194 KiB`；
   - `@jsquash/webp` WASM 实测产出真 `RIFF....WEBP`；
   - 10 份 PDF（共 30 页）合并 + 跨文档重排 + 90°/180° 旋转；
   - 4 份发票 `2合1`（A4 竖版 2 张）与 `4合1`（A4 横版 1 张 + 虚线裁切线）；
   - 加密 PDF（`/Encrypt`）、损坏截断 PDF、非 PDF 伪装、空文件、超大文件（>50MB 图 / >80MB PDF）均优雅中文提示；
   - 构建产物静态红线扫描：0 处 PDF 转 Word、0 处 `#c8f538`、0 处 `🔒/🚀/✨`、0 处外网域名。
2. **真实 Chromium 浏览器 + 真实 Web Worker + 真断网（`setOffline(true)`）E2E + `personal-qa qa-web` 全 PASS**：
   - `cat-image-studio` Web Worker `200KB 过审` 实测：`557 KB → 204 KB`（单张 `534 KB → 194 KB -64%`，`23 KB → 9.9 KB -56%`）；
   - `paper-pdf-workshop` 在 `setOffline(true)` 真断网态：顶栏自动亮出 `已断网 · 照常可用`，成功导出 `momoyu-发票4合1-1张A4.pdf`（5949 bytes，合法 `%PDF-`）并在断网态用 `pdf.js` 渲染出清晰 2×2 虚线裁切线成品页；
   - **`personal-qa qa-web`（v2.0 封板版）3/3 全绿 PASS**（`toolbox` / `cat-image-studio` / `paper-pdf-workshop` 全 4 档视口 `overflow=0px, brokenImg=0, truncated=0, lowContrast=0, consoleErr=0`）。
3. **10 张 344×576 高清双主题实测截图目录**：`/Users/zhongshuai/Documents/ChatGPT/momoyu-pet/plugins-src/toolbox-p0/qa-shots/`
   - `01-toolbox-light.png` / `02-toolbox-dark.png`（百宝箱道具架 Light/Dark）
   - `03-img-empty-light.png`（猫爪压图空态大拖拽热区）
   - `04-img-compress-200k-light.png`（200KB 过审暖绿成果条）
   - `05-img-watermark-light.png`（不遮字合规证件水印实时预览）
   - `06-img-idcard-a4-dark.png`（暗色模式证件正反 A4 实时预览）
   - `07-pdf-merge-grid-light.png`（3 列渐进缩略页网格）
   - `08-pdf-invoice-4up-dark.png`（暗色模式 + 已断网徽章 + 发票 4合1）
   - `09-pdf-watermark-preview-light.png`（PDF 首页叠层水印实时预览）
   - `10-pdf-invoice-4up-result-light.png`（断网态生成的发票 4合1 带虚线裁切线 A4 成品实看）

---

## 五、设计总监终审与 3 项微瑕全量闭环记录（2026-12-13 18:24）

- **设计总监独立评审结论**：**`8.7 / 10` 有条件 PASS**（3 条一票否决红线全过，批准带 3 项微修合入主仓 `registry.ts`，随主仓 macOS LaunchServices 实机终审一并复核，免单独静态二审）。
- **3 项微瑕已全部修复并二次复验 PASS**：
  1. **加密证件/图片防盗水印铺排密度 + 胶囊分组隔断**：`imageEngine.js` / `imageUiHelpers.js` 将斜铺步距收紧约 28%（保持 23% 轻透不遮字），`05`/`06` 实看证件正面与反面均稳定覆盖；`05`/`09` 底部排布/色调/日期 3 组胶囊间加入 `.tbx-chip-sep` 隔断并将 PDF 红调精简为「朱红」，单行零折行且首屏按钮完整可见。
  2. **修正批量 200KB 成果条语义**：批量 `>= 2` 张均达标时改为 `均 ≤ 200KB ✓ · 共省 63% (557 KB → 204 KB)`（`04-img-compress-200k-light.png` 实看无歧义）。
  3. **长文件名截断保留闭合右括号**：`.tbx-ellipsis-name` 仅包裹文件名本身，将 ` · N页）` 置于省略元素外部（`10-pdf-invoice-4up-result-light.png` 实看显示 `换一份 PDF（momoyu-发票4合1-1张A… · 1页）`）。
- **二次复验全绿证据**：`cat-image-studio` **160.4 KiB (0.157 MiB)**、`paper-pdf-workshop` **840.5 KiB (0.821 MiB)**（真实 Ed25519 验签 PASS）；单测与边界压测 **14 / 14 PASS**；Chromium 真断网 E2E + `personal-qa qa-web` **3 / 3 PASS**。
- **下一步**：已向同仓并行推进 v0.6 的会话（Item #30）发送合仓衔接请求，待 v0.6 提交收口后立即合入 `registry.ts` / `companionMain.ts` / `catalog.json` / `THIRD-PARTY-NOTICES.md` 并完成 `npm run build`、`cargo test --lib` 与 macOS LaunchServices 实机终验（仍绝不擅自推线上源）。

---

## 六、主仓合入与 macOS LaunchServices 实机联合验收（2026-12-13 18:49）

- **合入范围（基于 v0.6.0 `874132e`）**：
  - `src/plugins/catImageStudioPlugin.ts`、`src/plugins/paperPdfWorkshopPlugin.ts`、`src/plugins/registry.ts`（Vite 动态 `import()` 独立分包：`catImageStudioPlugin` 50.52 KiB gzip、`paperPdfWorkshopPlugin` 201.38 KiB gzip，默认主面板 `menu` 仅 26.00 KiB gzip，0 字节预加载）；
  - `public/plugins/{cat-image-studio,paper-pdf-workshop}/`（MSIX 内置与 Layer C 离线同源运行时资产）；
  - `src/companionMain.ts`（接入设计总监认可的双色暖纸图标 `paw-image` / `paper-pdf`、热门/最新置顶排位与中文/拼音模糊搜索词表）；
  - `plugins-src/catalog.json`（登记双插件 Layer C 元数据，未推线上源）；
  - `src-tauri/src/lib.rs`（`menu` 窗补充 `.disable_drag_drop_handler()` 与 `.on_download(|_, _| true)`，支持 Windows 原生拖拽与 macOS WKWebView 直接落盘）；
  - `THIRD-PARTY-NOTICES.md`（补齐 `upng-js`、`pako`、`@jsquash/webp`/`libwebp`、`pdf-lib`、`pdfjs-dist` 开源归属）。
- **全量校验全绿**：
  - License 严审：**21 / 21 PASS**（0 GPL/AGPL）；
  - P0 插件单测与边界压测：**14 / 14 PASS**；
  - 前端 `npm run build`（`tsc && vite build`）：PASS，双插件独立分包；
  - Rust `cargo test --lib`：**231 / 231 PASS**；
  - macOS Release 打包与 Apple Development 稳定签名：`/Applications/Momoyu.app`（9.51 MiB，`codesign --verify --deep --strict` PASS），经 LaunchServices 启动，LCU 实机验通双击唤面板、百宝箱 `TOP 1 猫爪压图工坊` / `TOP 2 暖纸 PDF 小作坊`、分别领取打开双插件零熔断（`faulted: {}`，RSS 84.3 MB）、模糊搜索「发票」精准命中 `暖纸 PDF 小作坊`；
  - 实机截图落盘：`qa-shots/live-macos-01-toolbox.jpg`、`live-macos-02-cat-image-studio.jpg`、`live-macos-03-paper-pdf-workshop.jpg`。
