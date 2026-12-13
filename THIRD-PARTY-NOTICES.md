# Third-Party Notices

摸摸鱼（Momoyu）基于以下开源项目构建与二次开发，特此致谢并遵守对应开源许可证：

## qianyiai/KuroCat
- **Repository**: https://github.com/qianyiai/KuroCat
- **Base Tag**: `v5.2.3`
- **License**: MIT License
- **Copyright**: Copyright (c) 2026 KuroCat Contributors
- **Usage**: 跨平台 Rust + Tauri v2 透明桌面宠物壳、全局硬件键鼠监听、输密码隐私防偷窥及换装底座框架。

## chanke17/KuroCat
- **Repository**: https://github.com/chanke17/KuroCat
- **License**: MIT License
- **Copyright**: Copyright (c) 2026 chanke17
- **Usage**: 2.5D 绘本矢量猫 HTML5 Canvas 渲染器与弹簧物理动作引擎（`public/chanke/spec.js`、`renderer.js`、`skins.json`：2.5D 球面转头、波霸大眼捕猎模式、三键翘后爪、四键甩尾、长猫拖拽及内置 9 款纯矢量绘本皮肤）。

## Other Core Open-Source Dependencies
- **Tauri v2** (MIT / Apache-2.0): https://github.com/tauri-apps/tauri
- **Three.js** (MIT): https://github.com/mrdoob/three.js
- **Vite** (MIT): https://github.com/vitejs/vite

## Toolbox On-Demand Offline Plugins (`cat-image-studio` & `paper-pdf-workshop`)
All direct and transitive dependencies verified permissive (0 GPL/AGPL):
- **upng-js** (MIT): https://github.com/photopea/UPNG.js — offline PNG palette quantization
- **pako** (MIT AND Zlib): https://github.com/nodeca/pako — zlib compression support
- **@jsquash/webp / libwebp** (Apache-2.0 / BSD-3-Clause): https://github.com/jamsinclair/jSquash — offline WebP encoder fallback for WKWebView
- **pdf-lib** (`@pdf-lib/standard-fonts`, `@pdf-lib/upng`, `tslib`) (MIT / 0BSD): https://github.com/Hopding/pdf-lib — offline PDF merge, split, N-up invoice layout, image-to-PDF & watermark overlay
- **pdfjs-dist** (Apache-2.0): https://github.com/mozilla/pdf.js — offline PDF page thumbnails & PDF-to-image rendering
