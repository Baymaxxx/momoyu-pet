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

## Leolty / Purrsor

- **Repository**: https://github.com/Leolty/purrsor (`ee6ae15ecd77d48825c4e32d132c8ec988b5f37a`)
- **License**: MIT License (full notice also included at `THIRD_PARTY_LICENSES/Purrsor-MIT.txt` and bundled inside macOS app Resources)
- **Usage**:
  - macOS 原生猫咪光标伴随模块（`src-tauri/native/purrsor/`）：基于 MIT 协议的 CatKit / Purrsor 二次改造，定制为摸摸鱼 9 款白描边贴纸小动物（含黑米/花卷/奶盖）、默认 50% 尺寸与 25%–150% 缩放、全中文化试玩/外观/骨骼动作/设置界面、默认摸摸鱼自有合规喵叫与呼噜音效、RC4 防黑箭头回闪与切应用加固及父进程心跳自毁保护。
  - Windows 光标物理与音频工具（`src-tauri/src/native_plugins/cursor/`）沿用其临界阻尼弹簧与输出设备监听思路。
  - 可选的 Freesound CC0 真猫音效来源详见 `THIRD_PARTY_LICENSES/Purrsor-MIT.txt` 与 `src-tauri/native/purrsor/Sources/CatKit/Voice.swift`。

MIT License

Copyright (c) 2026 Leolty

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
