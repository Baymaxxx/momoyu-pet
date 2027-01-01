# WorkBuddy · SkillHub 提交草稿

本地目录为 `momoyu-pet-skill/`。沿用[仓库技能母本](../../../skillhub-momoyu-pet/SKILL.md)的名称、版本和触发示例，补充 CLI 元数据、独立检测和 MCP 互动步骤。只提交这一个版本。技能可独立给出领养方式和检查状态。互动需要完成本机 MCP 配置。提交前核对账号归属、实名状态、可用分类和 slug，选 CLI 或网页一种方式。对外发布须经项目负责人确认。

| 表单项 | 建议内容 |
| --- | --- |
| 标识 / 展示名称 | `momoyu-desktop-cat` / 摸摸鱼桌角猫搭子 |
| 简介 | 为桌角领养一只小猫，看看它在不在，或请它为好消息庆祝。 |
| 作者 / 版本 / 许可 | Momoyu / 1.0.0 / MIT |
| 分类与标签 | 生活娱乐，摸摸鱼、桌面宠物、猫咪、情绪陪伴 |
| 适用平台 | macOS 和 Windows 可检测本机客户端，浏览器仅提供领养指引 |
| 图标候选 | 仓库 `store-assets/store-logo-300x300.png`，在表单中单独上传 |
| 本版变化 | 首次提供本机只读检查、分平台领养指引和四种可选小猫互动。 |
| 官网 / 支持 | https://lingjidan.cn · https://lingjidan.cn/join/#wish |
| 权限 | 本机安装位置和版本、同一用户进程与商店包查询。检测脚本不联网、不启动客户端、不读取对话。 |

## 渠道核对

[领养指南](https://lingjidan.cn/ai-install.md)、[macOS 脚本](https://lingjidan.cn/install.sh)、[Windows 脚本](https://lingjidan.cn/install.ps1)和[助手索引](https://lingjidan.cn/llms.txt)均已上线。Windows 默认指向 [Microsoft Store 0.6.7.0](https://apps.microsoft.com/detail/9MWJ1R4VJP6S)，可用 `winget install 9MWJ1R4VJP6S --source msstore`。[Scoop 0.6.8](https://github.com/Baymaxxx/scoop-momoyu/blob/main/bucket/momoyu.json) 也已上线。WinGet 社区源 `MomoyuStudio.Momoyu` 的 [PR #519476](https://github.com/microsoft/winget-pkgs/pull/519476) 带有 `Azure-Pipeline-Passed`，仍待管理员复核。

技能包本身无需 npm 依赖。若要在 WorkBuddy 中接入小猫互动，确认对应 npm 包已发布后，用 `npx -y momoyu-pet --mcp` 或 `npx -y momoyu-mcp` 配置一个本地 stdio 服务即可。发布前用本地源码 `node packages/momoyu-mcp/bin/momoyu.mjs --mcp` 联调。

## 本地验收

从本指南所在目录执行。ZIP 内的 `SKILL.md` 位于根目录，不要打包提交指南、上级目录或凭据。

```sh
cd momoyu-pet-skill
node scripts/check-momoyu.mjs
out="$(mktemp -d)/momoyu-desktop-cat-1.0.0.zip"
zip -X "$out" SKILL.md scripts/check-momoyu.mjs
unzip -l "$out"
printf '%s\n' "$out"
```

用未安装、已安装未运行、运行中三种情况复核输出。在 WorkBuddy 里分别试“让小猫探头看看”“Windows 怎么领养小猫”和普通问候。预期是按需互动、仅展示可用渠道、普通对话不触发。未配置 MCP 或桥接关闭时应明确说明无法确认动作。TRACE 结果以平台评测为准。

## CLI 途径

依照 [SkillHub 官方教程](https://www.skillhub.cn/tutorials) 安装 CLI，在已实名的发布账号下按教程登录。不要把登录凭据写进仓库或 ZIP。回到本指南所在目录，先检查当前身份、CLI 参数及元数据。

```sh
skillhub --version
skillhub auth whoami
skillhub publish --help
skillhub --skip-self-upgrade publish ./momoyu-pet-skill --dry-run
skillhub --skip-self-upgrade publish "$out" --dry-run
```

预检通过并获准发布后，由发布人执行 `skillhub publish ./momoyu-pet-skill --changelog "首次提供桌角小猫领养和互动指引"`。在个人中心查看审核状态。如遇标识冲突，先确认命名，再同步修改 `name` 和 `slug`。更新沿用已获批标识，提升版本并填写真实变更。

## 网页 ZIP 途径

1. 登录 [SkillHub](https://skillhub.cn)，完成实名，在个人中心或发布入口选择创建技能。
2. 在文件上传区选取上面生成的 ZIP，预览根目录和脚本。若页面仅支持文件夹，选择解压后包含 `SKILL.md` 的目录。
3. 逐项核对表格，检查中文简介、权限、MIT 和变更说明。如提供 WorkBuddy 适配选项，先用本地版验证。
4. 获准后提交审核。审核通过再用公开详情页验证安装及只读检测。不要重复通过 CLI 提交同一版本。
