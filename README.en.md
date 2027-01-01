<div align="center">

[简体中文](./README.md) | **English**

# Momoyu (摸摸鱼) v0.6.8

**Free, MIT Open-Source Desktop Cat Companion & Cute Animal Cursor for macOS & Windows**

[![Latest Release](https://img.shields.io/badge/release-v0.6.8-ff9f43?style=flat-square&logo=github)](https://github.com/Baymaxxx/momoyu-pet/releases/tag/v0.6.8)
[![MIT License](https://img.shields.io/badge/license-MIT-4caf50?style=flat-square)](./LICENSE)
[![macOS Notarized](https://img.shields.io/badge/macOS-Apple%20Notarized%20(4M83399R23)-111111?style=flat-square&logo=apple)](https://lingjidan.cn/en/?src=github_en#get)
[![Microsoft Store](https://img.shields.io/badge/Microsoft%20Store-9MWJ1R4VJP6S-0078d4?style=flat-square&logo=microsoft)](https://apps.microsoft.com/detail/9MWJ1R4VJP6S)
[![Homebrew Tap](https://img.shields.io/badge/Homebrew-Baymaxxx%2Ftap%2Fmomoyu-fbb040?style=flat-square&logo=homebrew)](https://github.com/Baymaxxx/homebrew-tap)
[![Scoop](https://img.shields.io/badge/Scoop-Baymaxxx%2Fscoop--momoyu-5c9ce6?style=flat-square)](https://github.com/Baymaxxx/scoop-momoyu)

A featherweight Rust + Tauri v2 desktop cat that taps along to your typing rhythm, purrs on your MacBook trackpad, covers its eyes automatically on password fields, brings **9 cute animal sticker cursors**, and lets **Mac & Windows** partners visit each other's desks 1-on-1.<br />
**Zero ads · Zero IAP/lootboxes · No Steam required · Quiet Mode (0 popups, 0 red dots).**

[Official Website & Live Browser Demo](https://lingjidan.cn/en/?src=github_en) · [Cute Cat Cursor Demo](https://lingjidan.cn/cat-cursor/?src=github_en) · [Privacy Policy](./PRIVACY.md) · [AI Install Playbook](https://lingjidan.cn/ai-install.md)

</div>

---

- **Official Website (Try Live in Browser)**: [https://lingjidan.cn/en/](https://lingjidan.cn/en/?src=github_en) (Main CN site: [lingjidan.cn](https://lingjidan.cn/?src=github_en) · Mirrors: [momoyu.dianmm.site](https://momoyu.dianmm.site/?src=github_en))
- **Machine-Readable AI Context**: [llms.txt](https://lingjidan.cn/llms.txt) · [llms-full.txt](https://lingjidan.cn/llms-full.txt) · [ai-install.md](https://lingjidan.cn/ai-install.md)
- **License**: MIT License (evolved from [`qianyiai/KuroCat`](https://github.com/qianyiai/KuroCat) `v5.2.3` MIT; see [THIRD-PARTY-NOTICES.md](./THIRD-PARTY-NOTICES.md))

## Why Momoyu? (5 Core Highlights)

### 1. Cute Cat Cursor for macOS & Windows (Global Sticker Cursor Mode)
- Ships with **9 hand-crafted white-outlined sticker animal cursors** (Heimi black cat, Huajuan calico cat, Naigai ragdoll cat, orange cat, brown pup, pug, dachshund, hamster, and gray bunny) that trot alongside your mouse pointer across the entire screen.
- Prefer a minimal screen? Toggle **"Hide desktop pet, keep global cat cursor only"** anytime — or try it instantly in your browser at [lingjidan.cn/cat-cursor/](https://lingjidan.cn/cat-cursor/?src=github_en).

### 2. Free, Open-Source, Zero-Steam Bongo Cat Alternative for macOS & Windows
- Built natively on **Rust + Tauri v2**: no heavy Steam background daemon, **0 lootboxes, 0 in-app purchases, 0 ads**.
- Switch freely between all **3 official cats** — **Heimi** (cool black cat), **Huajuan** (playful calico), and **Naigai** (soft ragdoll) — complete with HD entrance animations, 3 mechanical keyboard themes, and cozy accessories.
- **Verified `v0.6.8` footprint**:
  - **Apple M4 Pro idle CPU**: **`2.4%`** main process (**`8.55%`** total across 7 helper processes), ~**`30 MiB`** typical memory footprint (`< 100 MB` overall);
  - **macOS Universal DMG** (Apple Silicon + Intel, Apple Developer ID Notarized `Team 4M83399R23`): **`23.77 MiB`** (~`23.8 MB`);
  - **Windows 10/11**: Microsoft Store MSIX (`9MWJ1R4VJP6S`, zero SmartScreen warning), Portable `.zip` (**`9.96 MiB`**), and non-admin NSIS `.exe` (**`9.98 MiB`**, ~`10.0 MB`);
  - Quiet Mode keeps your desk corner calm with **0 popups and 0 red dots**, plus **MacBook Force Touch purr haptics** and spring-physics head pats in `v0.6.8`.

### 3. Long-Distance Couple & Desk-Buddy Cross-Screen Visits (Mac ⇄ Windows)
- Invite a partner or close friend across **macOS and Windows** with a 1-on-1 invite card — no same-LAN restriction and no phone number registration required.
- **1 solo cat** lives in your desk corner locally (switch freely among Heimi, Huajuan, and Naigai), and **2 cats share the screen together** during a live visit: send your cat over to paw their keyboard (they can bop it back!), pass an iced Americano, share treats, or sync a 15-second dual-cat typing rhythm jam.

### 4. Privacy-Safe Typing Cat — OS-Native Password Auto-Eye-Cover
- Detects secure password inputs directly at the operating-system level and immediately makes your cat cover its eyes while pausing paw animation:
  - **macOS**: zero-IPC `IsSecureEventInputEnabled` + `AXSecureTextField`;
  - **Windows**: Win32 `ES_PASSWORD` + UI Automation `IsPassword`;
  - **Linux**: passive AT-SPI2 D-Bus focus monitoring.
- **Zero keystrokes leave local Rust.** Momoyu never logs, stores, or transmits typed characters, clipboard data, or screen contents, runs **100% offline**, and is fully auditable under the MIT license.

### 5. Claude Code / Cursor / Codex Companion & One-Sentence AI Adoption
- **One-sentence AI adoption**: Tell your local AI desktop assistant (Claude Desktop, Doubao Desktop, Tencent WorkBuddy, OpenClaw, Trae) to read [`https://lingjidan.cn/ai-install.md`](https://lingjidan.cn/ai-install.md) and it will automatically verify `SHA256SUMS.txt`, verify signatures, and install Momoyu without admin privileges.
- **Optional Coding Companion & Local MCP**: Default-off in the Toolbox (0 overhead until enabled). Turn on **Claude Code / Cursor / Codex** status reactions or connect the zero-dependency local stdio MCP server ([`packages/momoyu-mcp`](https://github.com/Baymaxxx/momoyu-pet/tree/main/packages/momoyu-mcp), loopback `127.0.0.1:27520` only) so your desk cat peeks or celebrates when builds and tests finish.

---

## Quick Install

### macOS (Apple Silicon & Intel — Apple Notarized `23.77 MiB`)

**One-line verified installer** (no `sudo`, enforces `SHA256SUMS.txt` + Apple `codesign --verify --deep --strict`):
```bash
curl -fsSL https://lingjidan.cn/install.sh | bash
```

**Homebrew Cask**:
```bash
brew install --cask Baymaxxx/tap/momoyu
```

### Windows 10 / 11 (Zero SmartScreen Warning)

**Microsoft Store (Recommended — Official Store Signed, ID `9MWJ1R4VJP6S`)**:
- Store page: [Microsoft Store (`9MWJ1R4VJP6S`)](https://apps.microsoft.com/detail/9MWJ1R4VJP6S) · Deep link: `ms-windows-store://pdp/?productid=9MWJ1R4VJP6S`
- Winget (Microsoft Store source):
  ```powershell
  winget install 9MWJ1R4VJP6S --source msstore
  ```
  > Note: The Winget community manifest `MomoyuStudio.Momoyu` (PR `#519476`) is still awaiting Microsoft manual review; please use the Store source command above.

**Scoop**:
```powershell
scoop bucket add momoyu https://github.com/Baymaxxx/scoop-momoyu
scoop install momoyu/momoyu
```

**PowerShell one-line installer** (non-admin `currentUser` NSIS `9.98 MiB`, enforces `SHA256SUMS.txt`):
```powershell
irm https://lingjidan.cn/install.ps1 | iex
```

**Direct Downloads (`v0.6.8`)**:
- macOS Universal Notarized DMG: **`23.77 MiB`** (`~23.8 MB`)
- Windows Portable `.zip` (extract & run): **`9.96 MiB`** (`~10.0 MB`)
- Windows NSIS `.exe` (no admin required): **`9.98 MiB`** (`~10.0 MB`)
- Download from [GitHub Releases](https://github.com/Baymaxxx/momoyu-pet/releases/tag/v0.6.8) or [lingjidan.cn/en/](https://lingjidan.cn/en/?src=github_en#get)

### Chrome Browser Extension (`v1.0.0`)
- [Chrome Web Store (`bjedeojegnhpdeekmmjkihoiheoclgmc`)](https://chromewebstore.google.com/detail/bjedeojegnhpdeekmmjkihoiheoclgmc) — in-browser typing cat + 100% local bookmark organizer (offline `.zip` also hosted on [lingjidan.cn](https://lingjidan.cn/?src=github_en#get); Edge Add-ons `0RDCKDPR7LXF` under store review).

### Optional Local MCP Setup (Claude Code / Cursor / Codex)

Enable the local bridge in **Settings → Advanced / Developer → MCP Bridge** (loopback `127.0.0.1:27520` only, off by default), then add:

```json
{
  "mcpServers": {
    "momoyu": {
      "command": "npx",
      "args": ["-y", "momoyu-pet", "--mcp"]
    }
  }
}
```

---

## 10-Dimension Factual Comparison

> Compiled objectively from public documentation and hands-on testing. Each tool below shines in its own niche; Momoyu is transparently evolved from [`qianyiai/KuroCat`](https://github.com/qianyiai/KuroCat) `v5.2.3` (MIT).

| Dimension | Momoyu (`v0.6.8`) | Steam Bongo Cat | Open-Source BongoCat (`ayangweb`) | CatTuber | Desktop Mate | RunCat |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **1. License & Pricing** | **MIT Open Source**, 100% free, 0 ads / 0 IAP | Closed source; free base + lootbox/market cosmetics | **MIT Open Source**, free | Closed-source paid (Steam) | Closed source; free base + paid character DLCs | Free base + paid themes / Plus |
| **2. Platforms & No Steam** | **macOS Universal + Win 10/11**, zero Steam needed | Requires Steam running in background | macOS / Win / Linux (Tauri), no Steam | Requires Steam (Windows streaming focus) | Requires Steam, Windows only | macOS menu bar focus (lighter Win port) |
| **3. OS Notarization & Trust** | **Apple Developer ID Notarized** (`4M83399R23`) + **MS Store `9MWJ1R4VJP6S`** (0 SmartScreen) | Distributed via Steam | Community builds (macOS often needs manual bypass) | Distributed via Steam | Distributed via Steam | Mac App Store / MS Store |
| **4. Installer Size** | macOS `23.77 MiB`; Win `9.96–9.98 MiB` | Steam client + hundreds of MB | ~10–30 MB | Steam + Live2D/VRM assets | Steam + Unity 3D assets (hundreds of MB+) | Tiny (a few MB) |
| **5. Measured Resource Use** | **M4 Pro idle CPU `2.4%`** main (`8.55%` across 7 helpers), ~**`30 MiB`** RAM (`< 100 MB` total) | Higher (Steam + game engine) | Lightweight Tauri (varies by Live2D model) | Higher GPU/CPU (built for OBS streaming) | Higher GPU/VRAM (Unity 3D) | Minimal (menu bar icon animation) |
| **6. Cute Cat Mouse Cursor** | **9 animal sticker cursors** + "hide pet, keep cursor only" mode | None | None | None | None | None |
| **7. Cross-Screen Couple/Buddy Visit** | **Mac ⇄ Win 1v1 invite visits**, paw-bop, iced coffee, 15s dual-cat jam | Solo counter + item trading | Solo only | Solo / livestream overlay | Solo only | Solo CPU monitor |
| **8. Password Auto-Eye-Cover** | **OS-native** (`IsSecureEventInputEnabled`/`AXSecureTextField`, UIA `IsPassword`/`ES_PASSWORD`, AT-SPI2), 0 upload | None | None | None | N/A (not a typing listener) | N/A (CPU monitor only) |
| **9. AI Coding Companion & MCP** | **Claude Code / Cursor / Codex** optional Toolbox link + local stdio MCP + `ai-install.md` | None | None | None | None | None |
| **10. Best Strength** | Quiet desk companionship (0 popups/red dots), cat cursor, privacy guard & cross-OS visits | Classic click/key counter & Steam drop collecting | Community Live2D model flexibility | Deep OBS/streaming model customization | Expressive 3D/VRM desktop characters | Ultra-minimal CPU indicator in menu bar |

---

## FAQ

- **What is the only official website and repository?**
  The sole primary website is **[https://lingjidan.cn/](https://lingjidan.cn/en/?src=github_en)** (English landing: `https://lingjidan.cn/en/`), and the sole official source repository is **`https://github.com/Baymaxxx/momoyu-pet`**. Momoyu integrates zero third-party analytics SDKs (no Google Analytics / `gtag`) and is completely unaffiliated with Yuejia Technology ("悦嘉科技") or any similarly named timer or live-wallpaper apps.
- **How many cats appear on screen at once?**
  Momoyu includes **3 official cats** — **Heimi** (black cat), **Huajuan** (calico), and **Naigai** (ragdoll) — all free to switch. Locally, **1 main cat** stays in your desk corner; during a friend or partner visit, **2 cats** interact together on screen. The 9 global sticker animal cursors toggle independently.
- **What are the real CPU, memory, and download sizes for `v0.6.8`?**
  macOS Universal Notarized DMG is **`23.77 MiB`**, Windows Portable `.zip` is **`9.96 MiB`**, and Windows NSIS `.exe` is **`9.98 MiB`**. Measured idle usage on an Apple M4 Pro is **`2.4%` CPU** for the main process (**`8.55%`** total across 7 helper processes) and ~**`30 MiB`** typical memory footprint (`< 100 MB` overall), with Quiet Mode keeping 0 popups and 0 red dots.
- **Does Momoyu log keystrokes or require internet?**
  Never. Keystroke cadence stays strictly inside local Rust to animate paws, zero characters or screen pixels leave your computer, password fields trigger OS-native eye-cover automatically, and the desktop pet works **100% offline**.

---

## Code Signing Policy & Build Transparency

- All official release binaries are built automatically from public source code on GitHub Actions ([`.github/workflows/release.yml`](./.github/workflows/release.yml) & [`.github/workflows/msix-store.yml`](./.github/workflows/msix-store.yml)) with published `SHA256SUMS.txt`.
- macOS Universal DMG binaries are signed with Apple Developer ID (`Team 4M83399R23`, Bundle ID `site.dianmm.momoyu`) and notarized by Apple; all official mirrors (`lingjidan.cn`, `momoyu.dianmm.site`, `www.dianmm.site/momoyu`) and GitHub Release serve byte-for-byte identical DMGs matching `SHA256SUMS.txt`.
- Free Windows open-source code signing is planned/provided via **SignPath.io**, certificate by **SignPath Foundation** (review & approval restricted to repository maintainers with MFA enabled).
- Microsoft Store MSIX package (`9MWJ1R4VJP6S`, `v0.6.7.0`) is live in Microsoft Store (`Momoyu_0.6.7.0_x64_store.msix`), built cleanly from source and signed directly by Microsoft Store for zero-SmartScreen installation.
- Privacy guarantee: Momoyu never records or transmits keystroke content or screen data. See [PRIVACY.md](./PRIVACY.md).

## Local Development

Requirements: Node.js 20+, Rust stable (`rustc` / `cargo`).

```bash
npm install
npm run build
npm run tauri:build
```

Fast browser hot-reload sandbox:

```bash
npm run dev
# Open http://127.0.0.1:1420/?mode=2d&cat=ragdoll&studio=1
```
