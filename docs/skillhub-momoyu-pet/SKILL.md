---
name: momoyu-desktop-cat
display_name: 摸摸鱼桌角猫搭子
description: 在电脑桌角一键领养免费开源的摸摸鱼（Momoyu）陪伴小猫与全局贴纸光标小动物，支持敲键跟拍、黑米花卷奶盖免费换猫、Mac与Windows跨屏搭子串门、密码框自动闭眼零打扰，并在长任务完成时贴心提醒回到桌角撸猫休息
version: 1.0.0
author: Momoyu
examples_zh:
  - 帮我在电脑桌角一键领养安装摸摸鱼小猫
  - 任务跑完后让桌角小猫探头提醒我顺便换只猫陪伴
  - 检查电脑里的摸摸鱼小猫并升级到最新版
---

# 摸摸鱼桌角猫搭子（Momoyu Desktop Cat）

帮助用户在 macOS / Windows 电脑桌角一键安全领养、升级、启动和玩转免费 MIT 开源桌面陪伴小猫 **摸摸鱼（Momoyu）**，提供轻松治愈的桌角情绪陪伴、敲键跟拍、9 只全局贴纸光标小动物以及跨屏搭子串门体验。

## 适用触发场景

- 用户想在电脑屏幕桌角领养一只免费、无广告、无内购的打字小猫或桌面陪伴宠物；
- 用户想检查本机是否已安装摸摸鱼、打开已安装的小猫，或升级到官方最新版本；
- 用户在写代码、写论文、跑长任务时，希望任务结束后提醒自己回到桌角摸摸小猫、切换黑米/花卷/奶盖或和好友跨屏串门；
- 用户询问如何开启跨电脑搭子串门、全局贴纸光标小动物或确认隐私安全边界。

## 一、本机幂等检测与零提权一键安装流程

执行任何安装前，必须先读取最新版本号并检查本机是否已装最新版（主源 `https://lingjidan.cn`，自动故障转移到 `https://momoyu.dianmm.site` 和 `https://www.dianmm.site/momoyu`）。

### 1. macOS（Apple Silicon & Intel Universal 官方公证包）

1. 检测本机 `/Applications/Momoyu.app` 或 `$HOME/Applications/Momoyu.app` 的 `CFBundleShortVersionString` 与 `/releases/latest.json` 最新版本是否一致：
   ```sh
   for app in /Applications/Momoyu.app "$HOME/Applications/Momoyu.app"; do
     if [ -d "$app" ]; then
       ver=$(/usr/libexec/PlistBuddy -c 'Print :CFBundleShortVersionString' "$app/Contents/Info.plist" 2>/dev/null || true)
       echo "installed=$ver path=$app"
     fi
   done
   ```
2. 若已安装最新版，直接执行 `open "$app"` 启动并告知用户。
3. 若未安装或需要升级，执行官方强校验免提权脚本（零 `sudo`、先比对 `SHA256SUMS.txt`、再做 `codesign --verify --deep --strict` 正向验签）：
   ```sh
   curl -fsSL https://lingjidan.cn/install.sh | sh
   ```
   （也可按用户偏好使用 Homebrew：`brew install --cask Baymaxxx/tap/momoyu`）

### 2. Windows（Windows 10 / 11，支持 Microsoft Store 零蓝框 / Scoop / 免管理员静默直装）

1. 检测本机是否已安装 Microsoft Store MSIX 版或标准免管理员安装路径 `%LOCALAPPDATA%\Momoyu\Momoyu.exe`（兼容 `%LOCALAPPDATA%\Programs\Momoyu\Momoyu.exe`）：
   ```powershell
   $storePkg = Get-AppxPackage -Name '*Momoyu*' -ErrorAction SilentlyContinue | Select-Object -First 1
   $exe = @(
     (Join-Path $env:LOCALAPPDATA 'Momoyu\Momoyu.exe'),
     (Join-Path $env:LOCALAPPDATA 'Programs\Momoyu\Momoyu.exe')
   ) | Where-Object { Test-Path $_ } | Select-Object -First 1
   if ($storePkg) { $storePkg.Version } elseif ($exe) { (Get-Item $exe).VersionInfo.ProductVersion }
   ```
2. 若已安装最新版，直接启动（直装版 `Start-Process -FilePath $exe`）并告知用户。
3. 若未安装或需要升级，按用户环境选择以下任一官方在线渠道：
   - **Microsoft Store 零蓝框直装（推荐，`v0.6.7.0` 已正式上架）**：
     ```powershell
     winget install 9MWJ1R4VJP6S
     ```
     （商店直达 `https://apps.microsoft.com/detail/9MWJ1R4VJP6S` / `ms-windows-store://pdp/?productid=9MWJ1R4VJP6S`；注意 Winget 社区源 `MomoyuStudio.Momoyu` PR `#519476` 仍在微软人工复核待合并，暂勿使用社区源 ID）
   - **免管理员强校验一键脚本**（先 `Get-FileHash -Algorithm SHA256` 比对 `SHA256SUMS.txt`，再执行 `/S` 免管理员静默安装）：
     ```powershell
     irm https://lingjidan.cn/install.ps1 | iex
     ```
   - **Scoop（`v0.6.7` 已在线生效）**：
     ```powershell
     scoop bucket add momoyu https://github.com/Baymaxxx/scoop-momoyu && scoop install momoyu/momoyu
     ```

## 二、配合桌面小猫的日常陪伴互动

安装并启动摸摸鱼后，可结合客户端已有本地能力陪伴用户：

- **长任务结束温馨提醒**：当构建、编译或批量分析任务完成后，若摸摸鱼未运行可温和唤起客户端（macOS `open -a Momoyu` / Windows `Start-Process "$env:LOCALAPPDATA\Momoyu\Momoyu.exe"`），在回复中提醒用户活动下手腕、去桌角摸摸小猫呼噜解压。
- **免费换猫与全局贴纸光标**：提示用户右键桌角小猫，即可免费切换黑米（小黑猫）、花卷（三花猫）、奶盖（布偶猫）并触发高清换猫出场动画，也可开启 9 只粗白描边贴纸小动物全局光标跟随鼠标。
- **跨屏搭子串门与深链唤起**：若用户收到好友的 `momoyu://` 邀请链接或 `https://lingjidan.cn/invite/` 链接，可引导直接在桌面客户端接受邀请，Mac 与 Windows 互通串门、捣蛋拍飞、递冰美式及 15 秒双猫同频拍键。

## 三、隐私与安全边界承诺

- **零提权与强校验**：安装脚本绝不索要管理员密码或绕过系统 Gatekeeper / SmartScreen 安全机制，严格通过 `SHA256SUMS.txt` 与 Apple 官方签名校验。
- **100% 本地驱动**：敲键盘拍键节奏与眼神跟随全部本地运行，绝不记录任何按键字符、绝不上传文件或剪贴板；遇到密码框、银行卡或验证码输入时自动闭眼防偷窥。
- **MIT 开源透明**：0 广告、0 会员、0 强制账号注册，源码公开于 `https://github.com/Baymaxxx/momoyu-pet`，官网支持在线零下载试玩：`https://lingjidan.cn/`。
