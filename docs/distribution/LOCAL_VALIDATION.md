# 摸摸鱼 0.6.7 分发材料本地验收

2026-12-28 在 macOS arm64 验收，最终变基到包含 `a4f6e41` 的 `origin/main` 提交 `d94734d`（桌面端源码 0.6.8）。2027-01-01 因 npm 包名 `momoyu` 于 2026-12-30 被第三方注册，主包已更名为 `momoyu-pet`，与独立别名包 `momoyu-mcp` 同步发布与复测。本轮验收未向 npm 或三个平台上传文件。

## 审阅入口

| 内容 | 文件 |
| --- | --- |
| Windows 社区源 | [Scoop](v0.6.7-upgrade-kit/scoop-momoyu.json) · [WinGet 策略](v0.6.7-upgrade-kit/winget/WINGET_STRATEGY.md) · [A](v0.6.7-upgrade-kit/winget/option-a-baymaxxx-0.6.7/) · [B](v0.6.7-upgrade-kit/winget/option-b-momoyustudio-0.6.7/) |
| Microsoft Store | [包身份与中英文更新说明](v0.6.7-upgrade-kit/msstore-0.6.7-release-notes.md) |
| CLI / MCP | [源码用法](../../packages/momoyu-mcp/README.md) · [子进程测试](../../packages/momoyu-mcp/test/mcp.test.mjs) · [独立别名生成脚本](../../packages/momoyu-mcp/scripts/prepare-alias.mjs) |
| WorkBuddy | [技能](ai-ecosystems/workbuddy-skillhub/momoyu-pet-skill/SKILL.md) · [检测脚本](ai-ecosystems/workbuddy-skillhub/momoyu-pet-skill/scripts/check-momoyu.mjs) · [提交指南](ai-ecosystems/workbuddy-skillhub/SUBMISSION_GUIDE.md) |
| MCP 广场 | [魔搭](ai-ecosystems/modelscope-mcp/SUBMISSION.md) · [火山引擎](ai-ecosystems/volcengine-mcp/SUBMISSION.md) |

## 线上渠道核对

- [领养指南](https://lingjidan.cn/ai-install.md)、[macOS 脚本](https://lingjidan.cn/install.sh)、[Windows 脚本](https://lingjidan.cn/install.ps1)、[助手索引](https://lingjidan.cn/llms.txt) 的 GET 均返回 HTTP 200，与 `a4f6e41` 的对应文件逐字节一致。复测时[公开版本清单](https://lingjidan.cn/releases/latest.json)仍为 `v0.6.7`。新基线仅将领养指南和助手索引中的桌面端版本文字改为 0.6.8，两个脚本未变。未执行下载的脚本。隐私、支持、版本清单和下载校验清单均返回 200。
- [Microsoft Store](https://apps.microsoft.com/detail/9MWJ1R4VJP6S) 中国区目录包含 `MomoyuStudio.Momoyu` 0.6.7.0。安装用 `winget install 9MWJ1R4VJP6S --source msstore`。[Scoop 0.6.7](https://github.com/Baymaxxx/scoop-momoyu/blob/main/bucket/momoyu.json) 的公开清单与本地 JSON 一致。
- WinGet 社区源 [PR #519476](https://github.com/microsoft/winget-pkgs/pull/519476) 使用 `MomoyuStudio.Momoyu` 0.6.7，带有 `Azure-Pipeline-Passed`，仍待管理员人工复核。保留 A/B 两套材料供对照，勿重复提交。
- [官网](https://lingjidan.cn/downloads/Momoyu_0.6.7_x64-setup.exe)与 [GitHub Release](https://github.com/Baymaxxx/momoyu-pet/releases/download/v0.6.7/Momoyu_0.6.7_x64-setup.exe) 的 NSIS 包各 10,389,751 字节，SHA-256 均为 `65accd364ab390ae7c8048fb8a6dda115f689cb96078e629c3911e71e8dfb938`。未执行 EXE。

## 本地复测

| 检查 | 结果 |
| --- | --- |
| CLI 和 MCP | 在 `packages/momoyu-mcp/` 运行 `node --test`，Node 18.20.8、24.18.1 各 14/14。覆盖跨平台模拟、明确同意后安装、桥接关闭与超时、stdio 子进程及四项工具。 |
| npm 双包 | 两包均通过 `npm pack --dry-run` 和实际打包，文件及完整性一致。主包 10 个文件，别名包 8 个文件，无第三方运行依赖。每个版本的 Node 均在两个独立的空目录离线安装对应压缩包。两种 `npx` 入口共 4 组握手、ping、工具列表、指引、状态和桥接关闭回退通过。 |
| 桌面端 | 已签名的 macOS 0.6.7 原生 `--mcp` 列出动作。在隔离配置中用本机回环接收器验证 `--hook` 的庆祝、探头、呼噜、休息和中文气泡。未改动日常设置，未验收屏幕动画。Windows 分支使用模拟环境。 |
| SkillHub | 技能母本字段匹配，检测脚本识别本机 0.6.7。CLI 2026.8.5 禁网执行目录和双文件 ZIP 的 `--dry-run`，均返回 `dryRun=true`、`momoyu-desktop-cat@1.0.0`。ZIP 内两个文件逐字节匹配源码。 |
| 仓库 | Node 24 运行 `node --test --test-concurrency=3 scripts/test-*.mjs`，330 项中 328 通过，0 失败，2 项 Android 检查因缺少源码自动跳过。单跑 `scripts/test-ai-adopt-infra.mjs` 通过 6/6。桌面前端、官网构建及官网预算检查通过。 |
| 清单及安全 | PyYAML 与 jsonschema 校验全部 8 份 [WinGet 1.6.0 清单](https://github.com/microsoft/winget-cli/tree/master/schemas/JSON/manifests/v1.6.0) 和 [Scoop Schema](https://github.com/ScoopInstaller/Scoop/blob/master/schema.json)。B 方案仅用主域名，Scoop 自动更新 URL 可复现。5 处 JSON 示例、相对链接、用语与公开仓安全检查通过。 |

渲染测试通过原型创建实例，绕过了正常的字段初始化。原基线缺少毛线状态，新基线又引入弹簧效果。在 `scripts/test-music-stage-and-prefs.mjs` 的模拟实例中补齐 `yarn.current = null` 及真实的 `createPetSquashSpring()`，保留所有断言。未改动桌面端逻辑。

## 待发包与后续核对

本轮压缩包、日志与校验清单仅保存在验收工作树的 `.cache/distribution-v0.6.7/ready/`，未加入 Git。以下命令从该工作树根目录执行。发布前先校验文件、确认已登录公开 npm 且有包名和版本的发布权限。

```sh
(cd .cache/distribution-v0.6.7/ready && shasum -a 256 -c SHA256SUMS.txt)
npm publish .cache/distribution-v0.6.7/ready/momoyu-pet-0.1.0.tgz --access public --registry=https://registry.npmjs.org
npm publish .cache/distribution-v0.6.7/ready/momoyu-mcp-0.1.0.tgz --access public --registry=https://registry.npmjs.org
```

发布后在干净环境复核 `npx -y momoyu-pet --mcp` 和 `npx -y momoyu-mcp`，再按上方三份指南分别完成客户端联调与平台提交。SkillHub 的 TRACE 评分以平台测评为准。Windows 真机仍需复核安装、升级、唤起及卸载。
