# 火山引擎 MCP Market · 摸摸鱼

仅准备 [volcengine/mcp-server](https://github.com/volcengine/mcp-server) 目录条目及[大模型生态广场](https://www.volcengine.com/mcp-marketplace) 的 Local 表单。提交人应先确认项目授权、源码可访问、npm 包名归属和真机测试结果。仓库收录与控制台审核分别确认。参见[火山引擎 MCP 工具使用指南](https://docs.volcengine.com/docs/ai-agent-tools/mcp-tool-user-guide?lang=zh)。

## GitHub PR 草稿

- 建议标题为 `docs: add Momoyu local desktop cat MCP server`。
- 在当前主分支 README 的第三方服务「其他」列表补一条源码链接。若维护者要求独立目录，再按届时模板提供说明、配置与许可。保留原有排序、语言和链接格式。
- 拟增加的条目为 **[Momoyu](https://github.com/Baymaxxx/momoyu-pet/tree/main/packages/momoyu-mcp)** · A local desktop cat companion for macOS and Windows. Check on your cat, find adoption options or celebrate together.
- PR 正文说明本地 stdio、Node.js ≥ 18、MIT、无远程服务、无密钥。附 `node --test test/mcp.test.mjs`、`npm pack --dry-run` 及下表实测环境与结果。只附脱敏输出，注明模拟平台和真实系统的区别。

## 控制台 / 市场字段

| 字段 | 建议值 |
| --- | --- |
| 名称 / 英文名 / ID | 摸摸鱼 · 桌角小猫 / Momoyu Desktop Cat / `momoyu` |
| 简介 | 一只住在屏幕角落的小猫。看看它醒了没有，叫它探头，或请它用短气泡陪你庆祝。还没养猫时可查看领养指引。 |
| 类别和标签 | 其他 / 猫咪、桌角陪伴、桌面宠物、macOS、Windows |
| 提供方 / 发布账号 | Momoyu Contributors / 选择已授权的组织账号 |
| 版本 / 许可 | 0.1.0 / MIT，转载或分发须保留 LICENSE |
| 部署 / 传输 | Local / stdio，JSON-RPC 2.0，同一用户桌面会话 |
| 依赖 / 命令 | Node.js ≥ 18（零第三方依赖，无需 npm） / `node /path/to/momoyu-pet/packages/momoyu-mcp/bin/momoyu.mjs --mcp` |
| 备用入口 | `node /path/to/momoyu-pet/packages/momoyu-mcp/bin/momoyu-mcp.mjs`，与主入口提供同一组工具 |
| 费用 / 鉴权 / 必填环境变量 | 引导包免费，不需要鉴权或必填环境变量 |
| 源码 / 说明 | https://github.com/Baymaxxx/momoyu-pet/tree/main/packages/momoyu-mcp |
| 图标候选 | 仓库 `store-assets/store-logo-300x300.png` |
| 官网 / 支持 / 隐私 | https://lingjidan.cn · https://lingjidan.cn/join/#wish · https://lingjidan.cn/privacy/ |
| 更新说明 | 首次提供小猫状态、领养指引、唤起和四种情绪互动。 |

在控制台选择本地服务、填写上述字段并导入配置。如账号只提供远程 URL 或云托管入口，请保留本地方案，按平台提供的第三方收录流程核对。不要把回环地址填入公网服务栏。

## 领养入口核对

[领养指南](https://lingjidan.cn/ai-install.md)、[macOS 脚本](https://lingjidan.cn/install.sh)、[Windows 脚本](https://lingjidan.cn/install.ps1)和[助手索引](https://lingjidan.cn/llms.txt)均已上线。[Microsoft Store](https://apps.microsoft.com/detail/9MWJ1R4VJP6S) 已上架 0.6.7.0，[Scoop](https://github.com/Baymaxxx/scoop-momoyu/blob/main/bucket/momoyu.json) 已上线 0.6.8。WinGet 社区源 `MomoyuStudio.Momoyu` 的 [PR #519476](https://github.com/microsoft/winget-pkgs/pull/519476) 带有 `Azure-Pipeline-Passed`，仍待管理员复核。

## Trae 和火山方舟本地应用

Trae 可在本地 MCP 配置中合并以下内容。火山方舟高代码应用可在用户电脑上用本地 MCP 客户端读取同一配置，启动子进程。仅依赖 Node.js ≥ 18 内置模块，克隆仓库后无需 `npm install` 或发布 npm 包即可运行。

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

云端方舟或豆包无法直接访问用户桌面。使用 Function Call 时，由本机宿主完成 MCP 握手，把 `tools/list` 返回的名称、描述和 `inputSchema` 分别映射为函数的 `name`、`description` 与 `parameters`。以下是供方舟 Chat Completions 使用的工具字段示例。仅在收到用户互动请求后启用这个函数。

```json
{
  "tools": [
    {
      "type": "function",
      "function": {
        "name": "momoyu_cat_react",
        "description": "请本机小猫庆祝、探头、呼噜或休息。",
        "parameters": {
          "type": "object",
          "properties": {
            "action": { "type": "string", "enum": ["celebrate", "peek", "purr", "rest"] },
            "message": { "type": "string", "minLength": 1, "maxLength": 72 }
          },
          "required": ["action"],
          "additionalProperties": false
        }
      }
    }
  ]
}
```

本机宿主只接受下表四个函数。解析模型返回的参数 JSON，校验名称和参数，在用户授权范围内转为本地请求。例如收到庆祝请求后发送下列一行，读取 `result.content[0].text`，按实际结果回填与原调用 ID 对应的工具消息。不要把函数参数拼进 shell 命令。

```json
{"jsonrpc":"2.0","id":3,"method":"tools/call","params":{"name":"momoyu_cat_react","arguments":{"action":"celebrate","message":"好消息！"}}}
```

## Function Call 验收

| 用户请求与前提 | 函数 | 参数 | 预期 |
| --- | --- | --- | --- |
| 小猫在吗，未安装 | `momoyu_check_status` | `{}` | `installed=false`，附领养方式 |
| Windows 怎么领养 | `momoyu_get_adopt_guide` | `{"os":"windows"}` | `winget install 9MWJ1R4VJP6S --source msstore` 和 Scoop 步骤，不执行命令 |
| 只想在浏览器养猫 | `momoyu_get_adopt_guide` | `{"os":"browser"}` | Chrome 扩展直链。也支持 `macos`、`windows`，省略时列出全部 |
| 请叫醒小猫，已安装且未运行 | `momoyu_launch_cat` | `{}` | 成功提交启动请求时为 `launch_requested`，另查状态确认 |
| 请叫醒小猫，未安装 | `momoyu_launch_cat` | `{}` | `not_detected` 和领养指引，无下载 |
| 请小猫庆祝，已开启桥接 | `momoyu_cat_react` | `{"action":"celebrate","message":"好消息！"}` | 仅匹配客户端回执时为 `dispatched` |
| 请小猫探头，桥接关闭 | `momoyu_cat_react` | `{"action":"peek"}` | `isError=true`、`bridge_unavailable`，提示手动开启 |
| 非法动作 | `momoyu_cat_react` | `{"action":"jump"}` | 参数错误 `-32602`，不发送互动 |

## 权限与隐私

首次使用 npx 可能下载并缓存引导包。它可查询本机常见安装路径、进程、商店包和摸摸鱼配置中的开关与端口。启动工具只请求打开已安装应用。互动需要用户按需打开「设置 → 高级 / 开发者 → MCP 接入」，桌面端自带的其他本机 MCP 能力也会一并启用。若仍无法连接，可重启客户端。

仅请求本机 `127.0.0.1`（默认 `27520`），健康检查通过后才向客户端发动作、短气泡和固定来源、静音标记。气泡会显示在屏幕上，请勿输入隐私。服务不含遥测、无公网监听，不会替用户下载安装桌面端。模型请求会按宿主和模型服务的规则处理，只回传完成本次请求所需的结果。
