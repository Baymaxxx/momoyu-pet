# 摸摸鱼 Momoyu

在桌角养一只小猫。用命令行查看领养方式，或让支持本地 MCP 的助手请小猫探头、呼噜、休息、庆祝。需要 Node.js ≥ 18，仅使用内置模块。MIT。

## 本地运行（零依赖，无需 npm）

克隆[项目源码](https://github.com/Baymaxxx/momoyu-pet/tree/main/packages/momoyu-mcp)后，直接从 `packages/momoyu-mcp/` 目录运行，无需 `npm install` 或任何第三方依赖：

```sh
git clone --depth 1 https://github.com/Baymaxxx/momoyu-pet.git
cd momoyu-pet/packages/momoyu-mcp

node bin/momoyu.mjs --help
node bin/momoyu.mjs status
node bin/momoyu.mjs install --dry-run
node bin/momoyu.mjs install --yes
node bin/momoyu.mjs --mcp
```

- 无子命令时连接或唤起已安装的小猫，找不到时只展示领养方式。`status` 仅读取状态，`running: null` 表示无法确认进程。`install` 默认预览，`--dry-run` 优先于 `--yes`。
- 只有明确加上引导包的 `--yes` 才会尝试安装桌面端。macOS 用 `brew install --cask baymaxxx/tap/momoyu`，保留 Cask 的 SHA-256 校验。未找到标准位置的 Homebrew 时请使用[官网](https://lingjidan.cn)。
- Windows 用 [Microsoft Store](https://apps.microsoft.com/detail/9MWJ1R4VJP6S) 的 `winget install 9MWJ1R4VJP6S --source msstore`，找不到 WinGet 时请求打开 `ms-windows-store://pdp/?productid=9MWJ1R4VJP6S`，由用户在商店确认。
- [Chrome 扩展](https://chromewebstore.google.com/detail/bjedeojegnhpdeekmmjkihoiheoclgmc) 可单独使用。桌角互动需要本机桌面端。

## 桌面端领养渠道

[领养指南](https://lingjidan.cn/ai-install.md)、[助手索引](https://lingjidan.cn/llms.txt)、[macOS 安装脚本](https://lingjidan.cn/install.sh)和 [Windows 安装脚本](https://lingjidan.cn/install.ps1) 均已上线。引导包提供脚本链接供审阅，不下载或执行远程脚本。

Windows 已通过商店（MSIX 0.6.7.0）和 [Scoop](https://github.com/Baymaxxx/scoop-momoyu)（0.6.8）分发。使用 Scoop 时，首次添加桶后再安装。已有小猫请从原渠道更新。

```powershell
scoop bucket add momoyu https://github.com/Baymaxxx/scoop-momoyu
scoop install momoyu/momoyu
```

WinGet 社区源 `MomoyuStudio.Momoyu` 的 [PR #519476](https://github.com/microsoft/winget-pkgs/pull/519476) 已通过 Azure 流水线，仍待管理员复核。上方安装命令使用已生效的 `msstore` 源。

## 在助手里使用

将以下配置合并到支持本地 stdio 的客户端，如 WorkBuddy、Cursor、Claude Desktop 或 Cherry Studio。使用豆包、火山方舟或魔搭实验场前，请先确认所在环境可在本机启动子进程。仅云端运行的会话无法直接操作电脑上的猫。

桌面端、Node.js ≥ 18 和 MCP 客户端应在同一台电脑的同一个用户会话中。将下方 `/path/to/momoyu-pet` 替换为本机克隆仓库的绝对路径即可直接启动（零第三方依赖，无需发布或安装 npm 包）。

```json
{
  "mcpServers": {
    "momoyu": {
      "command": "node",
      "args": ["/path/to/momoyu-pet/packages/momoyu-mcp/bin/momoyu.mjs", "--mcp"]
    }
  }
}
```

| 工具 | 输入示例 | 结果 |
| --- | --- | --- |
| `momoyu_check_status` | `{}` | 平台、标准位置的安装状态、进程与桥接状态，未检测到时附领养方式 |
| `momoyu_get_adopt_guide` | `{"os":"windows"}` | 可选 `macos`、`windows` 或 `browser`，省略则返回全部 |
| `momoyu_cat_react` | `{"action":"celebrate","message":"好消息！"}` | `celebrate`、`peek`、`purr`、`rest` 分别对应开心、好奇、抚摸、睡觉。气泡可省略，限单行 1–72 字 |
| `momoyu_launch_cat` | `{}` | 已连接、请求启动、启动失败或未检测到。不会安装应用 |

也可直接将 `args` 指向 `bin/momoyu-mcp.mjs`（无需 `--mcp` 参数）。选择一个入口即可。

工具通过 `content[0].text` 返回 JSON。助手应在用户要求时才唤起或互动。只有收到匹配动作的派发回执才返回 `dispatched`，实际显示受桌面端设置影响。`bridge_unavailable` 表示无法确认派发。检查客户端是否运行，需要互动时从「设置 → 高级 / 开发者 → MCP 接入」手动开启。若仍无法连接，请重启客户端。默认关闭，打开后桌面端自带的其他 MCP 功能也会启用。

## 本机权限与边界

- 检查系统和用户 Applications 目录、Windows 常见安装路径、Scoop 或当前用户的 `MomoyuStudio.Momoyu` 商店包。macOS 调用 pgrep，Windows 调用 PowerShell 查询进程与包身份。自定义路径可能无法识别。不会上传目录、进程清单或配置。
- 读取摸摸鱼配置目录（支持 `MOMOYU_PROFILE_DIR`）中 `settings.json` 的 `mcpEnabled` 与 `mcpPort`。只请求 `127.0.0.1`，默认端口 `27520`，不扫描、不跟随重定向。对照桌面端 `src-tauri/src/mcp.rs` 的 `GET /health` 响应（兼容名 `kurocat`），匹配后才为互动 `POST /hook`。该检查不能验证本地进程身份。请勿在气泡中输入敏感信息。
- stdio 服务不监听网络、不含遥测、不修改设置、不调用安装命令，且仅依赖 Node.js 内置模块、不联网下载 npm 依赖。用户主动安装桌面端、桌面端自身与所选助手的数据处理各自独立。请留意助手是否向模型发送工具结果。[隐私政策](https://lingjidan.cn/privacy/) · [反馈](https://lingjidan.cn/join/#wish)

## 本地验收与包名

```sh
node --test test/mcp.test.mjs
npm pack --dry-run
node scripts/prepare-alias.mjs "$(mktemp -d)/momoyu-mcp"
```

主包提供 `momoyu-pet` 与 `momoyu-mcp` 两个可执行文件。[npx 按包名解析](https://docs.npmjs.com/cli/v11/commands/npm-exec/)，所以独立别名包也单独打包。上面的脚本只在全新目录生成相同版本的 stdio 包，不联网发布。两个包都包含同一份桥接代码，独立别名包只保留 `momoyu-mcp` 入口。
