---
name: momoyu-desktop-cat
slug: momoyu-desktop-cat
display_name: 摸摸鱼桌角猫搭子
displayName: 摸摸鱼桌角猫搭子
description: 在电脑桌角一键领养免费开源的摸摸鱼（Momoyu）陪伴小猫与全局贴纸光标小动物，支持敲键跟拍、黑米花卷奶盖免费换猫、Mac与Windows跨屏搭子串门、密码框自动闭眼零打扰，并在长任务完成时贴心提醒回到桌角撸猫休息
version: 1.0.0
author: Momoyu
examples_zh:
  - 帮我在电脑桌角一键领养安装摸摸鱼小猫
  - 任务跑完后让桌角小猫探头提醒我顺便换只猫陪伴
  - 检查电脑里的摸摸鱼小猫并升级到最新版
summary: 为桌角领养一只小猫，看看它在不在，或请它为好消息庆祝。
category: 生活娱乐
tags: [摸摸鱼, 桌面宠物, 猫咪, 情绪陪伴]
license: MIT
platforms: [macOS, Windows, browser]
---

# 摸摸鱼桌角猫搭子（Momoyu Desktop Cat）

摸摸鱼提供桌角情绪陪伴。仅在用户主动想领养、查看、升级、唤起摸摸鱼，想了解换猫和串门，或希望桌角小猫回应时使用。普通聊天、单独说“好开心”或提到真实宠物时，无需检查设备或弹出气泡。

## 输入和输出

输入是用户的请求，可带平台（`macos`、`windows`、`browser`）、动作（`celebrate`、`peek`、`purr`、`rest`）和可选的单行气泡（1–72 字）。默认用内置气泡，避免显示对话原文、姓名、账号或其他隐私。遇到平台不明的领养请求，先问用户想在哪个平台养猫。

用一两句话回答实际结果和下一步。区分“已发出启动请求”“客户端已接收动作”和“未能确认”。不要声称亲眼看到了动画。

## 如何处理

1. **想了解领养方式**。直接给出下方对应方式。有本机 MCP 时也可用 `momoyu_get_adopt_guide`，输入例如 `{"os":"windows"}`。仅咨询时无需检测设备。
2. **查看小猫**。用 `momoyu_check_status`，输入 `{}`。没有 MCP 或需要检查版本时，在技能根目录执行 `node scripts/check-momoyu.mjs`。需要 Node.js ≥ 18，无第三方依赖。脚本无参数，输出一行 JSON，包含 `platform`、`installed`、`running`、`version`、`channel` 和 `homepage`。`null` 表示无法判断。未检测到常见安装位置时，先请用户检查应用列表或自定义目录。没有 Node 或脚本受限时，改用手动查看。
3. **叫小猫出来**。用户明确要求时调用 `momoyu_launch_cat`，输入 `{}`。收到 `launch_requested` 后可查一次状态。未检测到客户端时只给领养指引。没有本地 MCP 时，请用户从应用列表打开摸摸鱼。
4. **让小猫回应**。用户明确要求时调用一次 `momoyu_cat_react`。庆祝用 `celebrate`，探头用 `peek`，呼噜用 `purr`，休息用 `rest`。只有 `dispatched` 表示客户端确认派发。收到 `bridge_unavailable` 时说明未确认，避免重复发送。如已安装，提示用户按需打开「设置 → 高级 / 开发者 → MCP 接入」。若仍无法连接，可重启客户端。该开关默认关闭，开启会同时启用桌面端自带的其他本机 MCP 功能。

## 安全领养与升级

安装或升级前先用脚本检测本机版本。直装版对照 [最新发布信息](https://lingjidan.cn/releases/latest.json) 的 `tag_name`（去掉开头的 v）。已是最新版就跳过下载，只按用户要求打开。商店、Homebrew 或 Scoop 安装的版本优先从原渠道更新，避免重复安装。无法确定版本时先说明情况。执行安装或升级前，说明来源和操作并取得用户明确确认。

- macOS 检查 `/Applications/Momoyu.app` 和 `$HOME/Applications/Momoyu.app` 的 `CFBundleShortVersionString`。可用 `brew install --cask baymaxxx/tap/momoyu`，保留 Homebrew 的 SHA-256 校验。
- Windows 检查 `%LOCALAPPDATA%\Momoyu\Momoyu.exe`、Programs 目录、Scoop 与商店包。首选已上架 0.6.7.0 的 [Microsoft Store](https://apps.microsoft.com/detail/9MWJ1R4VJP6S)，也可用 `winget install 9MWJ1R4VJP6S --source msstore`。
- 使用 [Scoop](https://github.com/Baymaxxx/scoop-momoyu) 的用户可领养 0.6.7。仅在桶尚未添加时执行 `scoop bucket add momoyu https://github.com/Baymaxxx/scoop-momoyu`，再执行 `scoop install momoyu/momoyu`。
- WinGet 社区源 `MomoyuStudio.Momoyu` 的 [PR #519476](https://github.com/microsoft/winget-pkgs/pull/519476) 已通过 Azure 流水线，仍待管理员复核。暂不提供社区源安装命令。
- 浏览器可打开 [Chrome 扩展](https://chromewebstore.google.com/detail/bjedeojegnhpdeekmmjkihoiheoclgmc)。桌面动作需要本机客户端。

用户指定官网直装时，先查看[官方指引](https://lingjidan.cn/ai-install.md)和对应的 [macOS 脚本](https://lingjidan.cn/install.sh)或 [Windows 脚本](https://lingjidan.cn/install.ps1)。[助手索引](https://lingjidan.cn/llms.txt)可核对最新渠道。先保存并审阅脚本，确认用户接受自动启动和匿名安装计数选项。脚本应在用户权限内比对 `SHA256SUMS.txt`，Mac 的 Universal 公证包还须通过 `codesign --verify --deep --strict`。任何下载或校验失败须停止。不要绕过系统保护。操作完成后再查一次版本和运行状态。

## 桌角日常

- 用户提前要求在长任务结束后提醒时，等任务实际完成再请小猫探头。没有本机桥接时可在对话中提醒用户回桌角摸摸猫。
- 从伴侣面板「我的猫」切换黑米、花卷、奶盖，或在设置开启全局贴纸光标。macOS 可选 9 只小动物。敲键跟拍在本机运行，密码框的闭眼表现依系统和隐私设置而定。
- 收到好友的 `momoyu://` 或 `https://lingjidan.cn/invite/` 邀请时，由用户在客户端确认，Mac 和 Windows 之间可跨屏串门。不要代发邀请或分享链接。

[官网](https://lingjidan.cn) · [隐私政策](https://lingjidan.cn/privacy/) · [反馈](https://lingjidan.cn/join/#wish)

## 示例

用户说“帮我看看小猫在不在”。如果检测到 macOS 上 `installed=true` 且 `running=false`，回答“这台 Mac 已经领养了小猫。它还没醒，可以从应用程序里打开摸摸鱼。”

用户说“让小猫替我庆祝一下”。输入 `{"action":"celebrate","message":"好消息！一起庆祝吧！"}`，只有收到 `dispatched` 才回答“小猫收到庆祝的消息啦。”
