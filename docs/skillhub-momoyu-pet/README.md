# 摸摸鱼桌角猫搭子（SkillHub 标准技能包）

本目录为 **摸摸鱼（Momoyu）** 面向腾讯 WorkBuddy **SkillHub（`skillhub.cn`）** 及各大桌面 AI Agent 技能市场准备的开箱即用标准技能包。

## 目录结构

```text
docs/skillhub-momoyu-pet/
├── SKILL.md   # SkillHub 标准技能定义（含 YAML Frontmatter 与幂等安全安装流程）
└── README.md  # 上架校验清单与本地使用说明
```

## 上架与合规核验清单

1. **YAML Frontmatter 合规**：
   - 必填字段完整：`name` (`momoyu-desktop-cat`)、`display_name`、`description`、`version`、`author`、`examples_zh`。
   - `description` 值内不含半角冒号加空格（`: `），避免触发 SkillHub YAML 解析异常。
   - `examples_zh` 严格控制在 3 条清晰自然的中文触发示例。
2. **口径与定位一致**：
   - 聚焦「桌角情绪陪伴、敲键跟拍、9 只全局贴纸光标、Mac ⇄ Windows 跨屏搭子串门、密码框自动闭眼零打扰」。
   - 不含任何与定位冲突的过时表述。
3. **安全与零提权校验链**：
   - 默认主源指向 `https://lingjidan.cn`，并内置自动故障转移到 `https://momoyu.dianmm.site` 和 `https://www.dianmm.site/momoyu`。
   - macOS（`install.sh`）强制校验 `SHA256SUMS.txt` 与 `codesign --verify --deep --strict`，零 `sudo`。
   - Windows 支持 Microsoft Store（`9MWJ1R4VJP6S`，`v0.6.7.0` 零 SmartScreen 蓝框，支持 `winget install 9MWJ1R4VJP6S`）、Scoop（`Baymaxxx/scoop-momoyu`，`v0.6.7` 已上线）及免提权 `install.ps1`（强制校验 `SHA256SUMS.txt`，采用 NSIS `currentUser` 静默参数 `/S` 安装至 `%LOCALAPPDATA%\Momoyu\Momoyu.exe`，零 UAC 提权）；Winget 社区源 `MomoyuStudio.Momoyu`（PR `#519476`）保留待合并口径。

## 本地验证

```bash
node --test scripts/test-ai-adopt-infra.mjs
```
