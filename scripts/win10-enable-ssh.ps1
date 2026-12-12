# 摸摸鱼 Momoyu — Windows 10/11 原生 OpenSSH 自动化自测一键开通脚本
# 用法：在 Windows 上右键开始菜单 -> 打开「Windows PowerShell（管理员）」粘贴执行

$ErrorActionPreference = "Stop"

Write-Host "[1/4] 检查并安装 Windows 原生 OpenSSH Server..." -ForegroundColor Cyan
$cap = Get-WindowsCapability -Online | Where-Object Name -like 'OpenSSH.Server*' | Select-Object -First 1
if ($cap.State -ne 'Installed') {
    Add-WindowsCapability -Online -Name $cap.Name | Out-Null
}

Write-Host "[2/4] 启动 sshd 并设为开机自动运行..." -ForegroundColor Cyan
Start-Service sshd
Set-Service -Name sshd -StartupType Automatic

Write-Host "[3/4] 放行入站 TCP 22 端口..." -ForegroundColor Cyan
if (!(Get-NetFirewallRule -Name "OpenSSH-Server-In-TCP" -ErrorAction SilentlyContinue)) {
    New-NetFirewallRule -Name "OpenSSH-Server-In-TCP" `
        -DisplayName "OpenSSH Server (sshd)" `
        -Enabled True -Direction Inbound -Protocol TCP -Action Allow -LocalPort 22 | Out-Null
}

Write-Host "[4/4] 准备免密公钥授权文件 (C:\ProgramData\ssh\administrators_authorized_keys)..." -ForegroundColor Cyan
$authFile = "C:\ProgramData\ssh\administrators_authorized_keys"
if (!(Test-Path $authFile)) {
    New-Item -ItemType File -Path $authFile -Force | Out-Null
}
icacls.exe $authFile /inheritance:r /grant "Administrators:F" /grant "SYSTEM:F" | Out-Null

$user = $env:USERNAME
$ips = (Get-NetIPAddress -AddressFamily IPv4 | Where-Object {
    $_.IPAddress -notlike '127.*' -and $_.IPAddress -notlike '169.254.*'
}).IPAddress -join ', '

Write-Host ""
Write-Host "=== Windows OpenSSH Server 已就绪 ===" -ForegroundColor Green
Write-Host "用户名: $user"
Write-Host "局域网 IP: $ips"
Write-Host "把上面两行发给 Mac 端，即可 10 秒配通免密 ssh win10 自动化装包与截图验收！"
