# 魔搭 MCP 广场 · 摸摸鱼

这是 [MCP 广场](https://modelscope.cn/mcp) 的 Local 提交草稿。选择自定义创建、仅本地可用。先确认仓库已合入、npm 正式包归属和安装入口，获得提交许可后再公开。以当前表单可选分类和发布账号为准。

## 基本信息

| 字段 | 填写内容 |
| --- | --- |
| 服务标识 / 英文名称 | `momoyu` / Momoyu Desktop Cat |
| 中文名称 | 摸摸鱼 · 桌角小猫 |
| 中文简介 | 看看桌角的小猫在不在，叫它出来，或让它用小动作和气泡回应一句好消息。还没领养也能查看适合本机的领养方式。 |
| English summary | Check on your desktop cat, wake it up, or celebrate a little moment together. Find adoption options for your device. |
| 分类 / 标签 | 生活娱乐（无对应项时选其他） / 猫咪、桌面宠物、情绪陪伴、macOS、Windows |
| 服务类型 / 连接协议 | Local，仅本地可用，stdio，JSON-RPC 2.0 |
| 托管 / 远程地址 | 仅展示与分发，不启用云托管，远程地址留空 |
| 作者 / 所属空间 | Momoyu Contributors / 选择项目授权的发布账号 |
| 版本 / 开源许可 / 费用 | 0.1.0 / MIT / 引导包免费，无需服务密钥 |
| 来源地址 | https://github.com/Baymaxxx/momoyu-pet/tree/main/packages/momoyu-mcp |
| 启动方式 / 启动命令 | 零依赖源码直跑（无需 npm）/ `node /path/to/momoyu-pet/packages/momoyu-mcp/bin/momoyu.mjs --mcp` |
| 备用入口 | `node /path/to/momoyu-pet/packages/momoyu-mcp/bin/momoyu-mcp.mjs`，两个入口选一个 |
| 官网 / 支持 | https://lingjidan.cn · https://lingjidan.cn/join/#wish |
| 隐私政策 | https://lingjidan.cn/privacy/ |
| 图标候选 | 仓库 `store-assets/store-logo-300x300.png` |
| 运行环境 | Node.js ≥ 18，npm / npx，macOS 或 Windows 本机桌面会话 |
| 环境变量 / 鉴权 / 计费 | 均无必填项。无需 API 密钥、账号、支付或访问令牌 |
| 首版变更 | 提供领养、状态查询、唤起和小猫互动四个本地工具。 |

## 服务配置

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

若表单分列填写，命令为 `node`，参数依次为本机 `packages/momoyu-mcp/bin/momoyu.mjs` 绝对路径与 `--mcp`，环境变量填 `{}`；零第三方依赖、无需 npm 发包或 `npm install`。

提交前核对 Windows 来源。[Microsoft Store](https://apps.microsoft.com/detail/9MWJ1R4VJP6S) 已上架 0.6.7.0，[Scoop](https://github.com/Baymaxxx/scoop-momoyu/blob/main/bucket/momoyu.json) 已上线 0.6.8。WinGet 社区源 `MomoyuStudio.Momoyu` 的 [PR #519476](https://github.com/microsoft/winget-pkgs/pull/519476) 带有 `Azure-Pipeline-Passed`，仍待管理员复核。请使用商店源命令。

## 详情页正文

让小猫在屏幕一角陪着你。第一次见面可以先看看适合自己的领养方式，养好后试试说“请小猫探头看看我”。

[领养指南](https://lingjidan.cn/ai-install.md)、[macOS 脚本](https://lingjidan.cn/install.sh)、[Windows 脚本](https://lingjidan.cn/install.ps1)和[助手索引](https://lingjidan.cn/llms.txt)均已上线。Windows 可以用 `winget install 9MWJ1R4VJP6S --source msstore`，或在领养指南中查看 Scoop 用法。

在支持本机 stdio 的客户端中导入以上配置。首次用 npx 时，npm 可能下载并缓存引导包。桌角互动需要同机运行摸摸鱼，按需在「设置 → 高级 / 开发者 → MCP 接入」中开启。若仍无法连接，可重启客户端。该选项默认关闭，会同时启用桌面端自带的其他本机 MCP 功能。浏览器扩展仅可独立体验。云端实验场无法访问你电脑上的小猫。

| 试着说 | 工具和参数 | 返回 |
| --- | --- | --- |
| 看看小猫醒了吗 | `momoyu_check_status` · `{}` | 平台、安装状态、进程和桥接状态，无法确认进程时为 `null` |
| Windows 怎么养猫 | `momoyu_get_adopt_guide` · `{"os":"windows"}` | Microsoft Store 产品 `9MWJ1R4VJP6S`、商店源命令与 Scoop 步骤。可选 `macos`、`windows`、`browser`，省略时列出全部 |
| 请小猫出来 | `momoyu_launch_cat` · `{}` | 已连接、请求启动或未检测到时的领养指引。启动失败时提示手动打开 |
| 请小猫替我庆祝 | `momoyu_cat_react` · `{"action":"celebrate","message":"太好啦！"}` | `action` 必填，可用 `celebrate`、`peek`、`purr`、`rest`。可选气泡为单行 1–72 字 |

工具输出在 `content[0].text` 中，格式为 JSON。收到 `dispatched` 表示桌面端确认派发。若收到 `bridge_unavailable`，检查客户端和开关，避免重复发消息。

### 权限、隐私与许可

状态检测检查常用安装路径、当前用户进程和 Windows 商店包，读取摸摸鱼配置中的桥接开关和端口。只有启动工具会请求操作系统打开已安装客户端。请在用户主动要求时调用唤起和互动。工具不会安装或下载桌面端。

连接仅指向本机 `127.0.0.1`，默认端口 `27520`。检测读取健康状态，互动发送动作、短气泡、来源标记和静音标记。没有遥测或远端 MCP 服务。气泡可能显示在屏幕上，避免输入隐私。所选助手可能将工具参数和结果发送给其模型，请核对客户端设置。引导包以 MIT 许可发布，分发时保留包内 LICENSE 的版权及许可声明。

## 发布前复验

在同机本地客户端完成握手并检查四个工具。先在未安装环境验证指引，再在关闭桥接时验证降级，最后开启桥接验证一条庆祝消息的确认。若页面只有云端调试，记录本机测试环境和结果，保留 Local 类型。
