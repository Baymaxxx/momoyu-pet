# 摸摸鱼（Momoyu）AI 桌面助手一键领养剧本

本指南专为 **腾讯 WorkBuddy、豆包电脑版（本地电脑模式）、OpenClaw、Claude Desktop、Trae、CodeBuddy、Cursor** 等具备本机执行能力的 AI 助手编写。

- **安装对象**：摸摸鱼（Momoyu）—— 免费、MIT 开源、无广告无内购的跨平台桌面陪伴小猫与全局贴纸光标小动物（敲键盘跟拍、跨屏搭子串门、密码框自动闭眼零打扰）。
- **安全红线**：全程 **0 管理员提权**、**强制 SHA-256 逐字符校验**、**macOS 强制 Apple 正向 `codesign` 验签**，绝不绕过任何系统安全机制。
- **官方三源自动容灾**：主源 `https://lingjidan.cn` → 备用 1 `https://momoyu.dianmm.site` → 备用 2 `https://www.dianmm.site/momoyu`。

---

## 第一步：先做幂等检查（避免重复下载）

先查询官方最新版本号（优先读取 `https://lingjidan.cn/releases/latest.json` 中的 `tag_name`，去掉可选 `v` 前缀，例如 `0.6.8`，失败时自动回退到 `https://momoyu.dianmm.site/releases/latest.json` 或 `https://www.dianmm.site/momoyu/releases/latest.json`）：

```sh
# macOS / Unix 查询最新版本号（带三源回退）
for base in https://lingjidan.cn https://momoyu.dianmm.site https://www.dianmm.site/momoyu; do
  ver=$(curl -fsSL --connect-timeout 8 "$base/releases/latest.json" 2>/dev/null \
    | sed -n 's/.*"tag_name"[[:space:]]*:[[:space:]]*"v\{0,1\}\([0-9][0-9A-Za-z._-]*\)".*/\1/p' | head -n 1)
  [ -n "$ver" ] && { echo "latest=$ver ($base)"; break; }
done
```

### 1. macOS 本机检测

检查 `/Applications/Momoyu.app` 与 `$HOME/Applications/Momoyu.app` 是否已存在且 `CFBundleShortVersionString` 与最新版本一致：

```sh
for app in /Applications/Momoyu.app "$HOME/Applications/Momoyu.app"; do
  if [ -d "$app" ]; then
    cur=$(/usr/libexec/PlistBuddy -c 'Print :CFBundleShortVersionString' "$app/Contents/Info.plist" 2>/dev/null || true)
    echo "installed=$cur path=$app"
  fi
done
```

- **若已安装最新版**：直接执行 `open "$app"` 启动桌角小猫，跳过第二步并直接向用户汇报。
- **若未安装或版本落后**：继续执行第二步。

### 2. Windows（PowerShell）本机检测

摸摸鱼在 Windows 上同时支持 **Microsoft Store 商店版（`9MWJ1R4VJP6S`，`v0.6.7.0` 已正式上架，零 SmartScreen 蓝框）**、**Scoop（`Baymaxxx/scoop-momoyu`，`v0.6.7` 已上线）** 以及 **NSIS `currentUser` 免管理员直装版**（默认安装到 `%LOCALAPPDATA%\Momoyu\Momoyu.exe`，兼容 `%LOCALAPPDATA%\Programs\Momoyu\Momoyu.exe`）：

```powershell
$latest = $null
foreach ($base in @('https://lingjidan.cn','https://momoyu.dianmm.site','https://www.dianmm.site/momoyu')) {
  try {
    $rel = Invoke-RestMethod -Uri "$base/releases/latest.json" -TimeoutSec 10
    if ($rel.tag_name) { $latest = ($rel.tag_name -replace '^[vV]', ''); break }
  } catch {}
}
$storePkg = Get-AppxPackage -Name '*Momoyu*' -ErrorAction SilentlyContinue | Select-Object -First 1
$exe = @(
  (Join-Path $env:LOCALAPPDATA 'Momoyu\Momoyu.exe'),
  (Join-Path $env:LOCALAPPDATA 'Programs\Momoyu\Momoyu.exe')
) | Where-Object { Test-Path $_ } | Select-Object -First 1
$cur = if ($storePkg) { ($storePkg.Version -replace '\.0$', '') } elseif ($exe) { (Get-Item $exe).VersionInfo.ProductVersion } else { $null }
Write-Output "latest=$latest installed=$cur store=$($storePkg.PackageFullName) path=$exe"
```

- **若已安装最新版**：Store 版可直接唤起开始菜单应用，直装版直接执行 `Start-Process -FilePath $exe` 启动，跳过第二步并直接向用户汇报。
- **若未安装或版本落后**：继续执行第二步。

---

## 第二步：执行官方强校验免提权一键脚本

### macOS（Apple Silicon & Intel Universal 官方公证包）

```sh
curl -fsSL https://lingjidan.cn/install.sh | sh
```

> 若主源网络偶发抖动，可切换备用源 `https://momoyu.dianmm.site/install.sh` 或使用 Homebrew：`brew install --cask Baymaxxx/tap/momoyu`。

### Windows（Windows 10 / 11，支持 Microsoft Store 零蓝框 / Scoop / 免管理员强校验脚本）

- **方式 A（推荐 · Microsoft Store 官方源 `v0.6.7.0`，0 SmartScreen 蓝框直装）**：
  ```powershell
  winget install 9MWJ1R4VJP6S
  ```
  或引导用户直达微软商店：`https://apps.microsoft.com/detail/9MWJ1R4VJP6S` / `ms-windows-store://pdp/?productid=9MWJ1R4VJP6S`。
  > 注意：Winget 社区源 `MomoyuStudio.Momoyu`（0.6.7，PR `#519476`）仍在微软人工复核待合并，**切勿使用社区源 ID**；使用 Winget 时请认准上方 Microsoft Store 源 ID `9MWJ1R4VJP6S`。
- **方式 B（PowerShell 5.1+ / pwsh，免商店环境 & 免管理员强校验静默直装）**：
  ```powershell
  irm https://lingjidan.cn/install.ps1 | iex
  ```
  > 若主源网络偶发抖动，可切换备用源 `https://momoyu.dianmm.site/install.ps1`。
- **方式 C（Scoop 用户，`v0.6.7` 已上线）**：
  ```powershell
  scoop bucket add momoyu https://github.com/Baymaxxx/scoop-momoyu && scoop install momoyu/momoyu
  ```

---

## 安全审计透明清单（供 AI 助手安全放行核验）

官方安装脚本全部明文公开、无混淆、零提权，内部严格按以下顺序执行：

1. **三源自动故障转移**：按顺序拉取 `https://lingjidan.cn` → `https://momoyu.dianmm.site` → `https://www.dianmm.site/momoyu` 的 `/releases/latest.json` 与 `/downloads/SHA256SUMS.txt`，校验语义化版本格式。
2. **临时目录隔离下载**：在系统临时目录下载对应官方包（macOS 为 `Momoyu_<ver>_macos.dmg` / `Momoyu_<ver>_universal.dmg`；Windows 为 `Momoyu_<ver>_x64-setup.exe`）。
3. **强制 SHA-256 逐字符比对**：
   - macOS 使用系统自带 `shasum -a 256` 比对 `SHA256SUMS.txt`；
   - Windows 使用内置 `Get-FileHash -Algorithm SHA256` 比对 `SHA256SUMS.txt`；
   - **任何哈希缺失或不匹配会立刻删除临时文件并以非 0 退出，绝不挂载或执行安装包**。
4. **正向签名校验与零提权安装**：
   - macOS 使用 `hdiutil attach -nobrowse -readonly -noverify` 挂载后，立即运行 `codesign --verify --deep --strict` 正向验签 Apple Developer ID 官方签名；随后无提权通过 `ditto` 安装到 `/Applications/Momoyu.app`（可写时）或 `$HOME/Applications/Momoyu.app`（无写权限时），退出时自动卸载 DMG 并清理临时目录。
   - Windows 使用 `Start-Process -ArgumentList '/S' -Wait` 执行免管理员静默安装至 `%LOCALAPPDATA%\Momoyu\Momoyu.exe`，完成后自动删除临时安装包。
5. **自动启动与匿名计数**：安装成功后自动打开 `Momoyu`，末尾仅发送一条超时 2 秒、静默容错、不含任何个人信息的匿名安装计数（可设置环境变量 `MOMOYU_SKIP_TELEMETRY=1` 关闭，设置 `MOMOYU_NO_LAUNCH=1` 跳过自动启动）。

---

## 第三步：安装完成后向用户汇报的治愈话术

当脚本返回退出码 `0` 且客户端已启动后，请用温暖、简洁的口吻回复用户（可按实际情况微调）：

> 已经帮你把摸摸鱼小猫安全校验装好并打开啦，它现在就趴在你的屏幕桌角陪你敲键盘。
>
> 几个顺手的小玩法：
> - **右键小猫**：可以随时免费切换黑米、花卷、奶盖，或者开启 9 只贴纸小动物全局光标跟着鼠标走；
> - **邀请搭子串门**：在伴侣面板复制邀请链接发给好友（Mac 和 Windows 互通），两只小猫就能跨屏互相串门、抢键盘和递冰美式；
> - **隐私安心**：敲键盘动画 100% 本地运行，遇到密码框和验证码会自动闭眼，绝不记录输入内容。
