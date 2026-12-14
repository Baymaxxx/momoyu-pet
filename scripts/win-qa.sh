#!/usr/bin/env bash
# 摸摸鱼 Momoyu — Windows 10/11 原生 SSH 自动化装包、交互启动与无损截屏验收脚本
# 前置：已配通 ~/.ssh/config 的 `Host win10`（参考 scripts/win10-enable-ssh.ps1）
set -euo pipefail

HOST="${WIN_SSH_HOST:-win10}"
CMD="${1:-verify}"
DEFAULT_EXE_URL="https://www.dianmm.site/momoyu/downloads/Momoyu_0.6.4_x64-setup.exe"

run_ps() {
  local script="$1"
  local encoded
  encoded=$(printf '%s' "$script" | iconv -f UTF-8 -t UTF-16LE | base64 | tr -d '\n')
  ssh -o ConnectTimeout=8 "$HOST" "powershell -NoProfile -NonInteractive -OutputFormat Text -EncodedCommand $encoded"
}

case "$CMD" in
  ping)
    ssh -o ConnectTimeout=8 "$HOST" "whoami && hostname"
    ;;

  install)
    URL="${2:-$DEFAULT_EXE_URL}"
    echo "[win-qa] Downloading & silently installing $URL on $HOST..."
    run_ps "
      \$ErrorActionPreference = 'Stop'
      Stop-Process -Name 'Momoyu' -Force -ErrorAction SilentlyContinue
      Start-Sleep -Milliseconds 600
      \$dst = Join-Path \$env:TEMP 'Momoyu_setup.exe'
      curl.exe -fsSL '$URL' -o \$dst
      \$size = (Get-Item \$dst).Length
      Write-Output \"Downloaded: \$dst (\$size bytes)\"
      \$p = Start-Process -FilePath \$dst -ArgumentList '/S' -Wait -PassThru
      Write-Output \"Installer exit code: \$(\$p.ExitCode)\"
      if (\$p.ExitCode -ne 0) { exit \$p.ExitCode }
      \$exe = Join-Path \$env:LOCALAPPDATA 'Momoyu\\Momoyu.exe'
      if (!(Test-Path \$exe)) {
        \$exe = (Get-ChildItem -Path \$env:LOCALAPPDATA -Filter 'Momoyu.exe' -Recurse -ErrorAction SilentlyContinue | Select-Object -First 1).FullName
      }
      Write-Output \"Installed binary: \$exe\"
      if (\$exe) {
        \$vi = (Get-Item \$exe).VersionInfo
        Write-Output \"FileVersion: \$(\$vi.FileVersion)  ProductVersion: \$(\$vi.ProductVersion)\"
      }
    "
    ;;

  launch)
    ARGS="${2:---friends}"
    echo "[win-qa] Launching Momoyu.exe $ARGS in interactive Windows desktop session..."
    run_ps "
      \$ErrorActionPreference = 'Stop'
      Stop-Process -Name 'Momoyu' -Force -ErrorAction SilentlyContinue
      Start-Sleep -Milliseconds 500
      \$exe = Join-Path \$env:LOCALAPPDATA 'Momoyu\\Momoyu.exe'
      if (!(Test-Path \$exe)) {
        \$exe = (Get-ChildItem -Path \$env:LOCALAPPDATA -Filter 'Momoyu.exe' -Recurse -ErrorAction SilentlyContinue | Select-Object -First 1).FullName
      }
      if (!\$exe) { throw 'Momoyu.exe not found' }
      \$taskName = 'MomoyuQA_Launch'
      Unregister-ScheduledTask -TaskName \$taskName -Confirm:\$false -ErrorAction SilentlyContinue
      \$action = New-ScheduledTaskAction -Execute \$exe -Argument '$ARGS' -WorkingDirectory (Split-Path \$exe)
      \$me = [System.Security.Principal.WindowsIdentity]::GetCurrent().Name
      \$principal = New-ScheduledTaskPrincipal -UserId \$me -LogonType Interactive -RunLevel Limited
      Register-ScheduledTask -TaskName \$taskName -Action \$action -Principal \$principal -Force | Out-Null
      Start-ScheduledTask -TaskName \$taskName
      Start-Sleep -Seconds 5
      Unregister-ScheduledTask -TaskName \$taskName -Confirm:\$false -ErrorAction SilentlyContinue
      Get-Process -Name 'Momoyu' -ErrorAction SilentlyContinue | ForEach-Object {
        Write-Output \"PID=\$(\$_.Id) Session=\$(\$_.SessionId) MB=\$([math]::Round(\$_.WorkingSet64/1MB,1)) Title='\$(\$_.MainWindowTitle)'\"
      }
    "
    ;;

  status)
    echo "[win-qa] Inspecting Momoyu process & network request health on $HOST..."
    run_ps "
      Write-Output '=== Processes ==='
      Get-Process -Name 'Momoyu' -ErrorAction SilentlyContinue | ForEach-Object {
        Write-Output \"PID=\$(\$_.Id) Session=\$(\$_.SessionId) MB=\$([math]::Round(\$_.WorkingSet64/1MB,1)) Title='\$(\$_.MainWindowTitle)'\"
      }
      \$curls = (Get-Process -Name 'curl' -ErrorAction SilentlyContinue | Measure-Object).Count
      Write-Output \"Active curl count: \$curls\"
      \$tmp = Join-Path \$env:APPDATA 'momoyu-pet\\tmp'
      \$tmpCount = if (Test-Path \$tmp) { (Get-ChildItem \$tmp | Measure-Object).Count } else { 0 }
      Write-Output \"AppData tmp residual count: \$tmpCount\"
      \$exe = Join-Path \$env:LOCALAPPDATA 'Momoyu\\Momoyu.exe'
      if (Test-Path \$exe) { Write-Output \"Installed ProductVersion: \$((Get-Item \$exe).VersionInfo.ProductVersion)\" }
    "
    ;;

  screenshot)
    OUT="${2:-/tmp/win10-momoyu-qa.png}"
    echo "[win-qa] Capturing lossless interactive desktop screenshot on $HOST -> $OUT..."
    run_ps "
      \$ErrorActionPreference = 'Stop'
      \$ps1 = Join-Path \$env:TEMP 'momoyu_shot.ps1'
      \$outPng = Join-Path \$env:TEMP 'momoyu_qa_shot.png'
      Remove-Item -Force -ErrorAction SilentlyContinue \$outPng
      @'
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
\$src = @\"
using System.Runtime.InteropServices;
public class DpiAware { [DllImport(\"user32.dll\")] public static extern bool SetProcessDPIAware(); }
\"@
Add-Type -TypeDefinition \$src
[DpiAware]::SetProcessDPIAware() | Out-Null
\$bounds = [System.Windows.Forms.SystemInformation]::VirtualScreen
\$bmp = New-Object System.Drawing.Bitmap \$bounds.Width, \$bounds.Height
\$gfx = [System.Drawing.Graphics]::FromImage(\$bmp)
\$gfx.CopyFromScreen(\$bounds.Location, [System.Drawing.Point]::Empty, \$bounds.Size)
\$bmp.Save('__OUT__', [System.Drawing.Imaging.ImageFormat]::Png)
\$gfx.Dispose()
\$bmp.Dispose()
'@.Replace('__OUT__', \$outPng) | Set-Content -Encoding UTF8 \$ps1
      \$taskName = 'MomoyuQA_Shot'
      Unregister-ScheduledTask -TaskName \$taskName -Confirm:\$false -ErrorAction SilentlyContinue
      \$action = New-ScheduledTaskAction -Execute 'powershell.exe' -Argument \"-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File \`\"\$ps1\`\"\"
      \$me = [System.Security.Principal.WindowsIdentity]::GetCurrent().Name
      \$principal = New-ScheduledTaskPrincipal -UserId \$me -LogonType Interactive -RunLevel Limited
      Register-ScheduledTask -TaskName \$taskName -Action \$action -Principal \$principal -Force | Out-Null
      Start-ScheduledTask -TaskName \$taskName
      for (\$i = 0; \$i -lt 20; \$i++) {
        if (Test-Path \$outPng) { break }
        Start-Sleep -Milliseconds 400
      }
      Unregister-ScheduledTask -TaskName \$taskName -Confirm:\$false -ErrorAction SilentlyContinue
      if (!(Test-Path \$outPng)) { throw 'Screenshot file was not created (is Windows desktop unlocked?)' }
      Write-Output \"Saved remote screenshot: \$outPng (\$( (Get-Item \$outPng).Length ) bytes)\"
    "
    REMOTE_TEMP=$(ssh "$HOST" 'powershell -NoProfile -Command "$env:TEMP"' | tr -d '\r\n' | tr '\\' '/')
    scp -q "$HOST:${REMOTE_TEMP}/momoyu_qa_shot.png" "$OUT"
    ls -lh "$OUT"
    ;;

  verify)
    URL="${2:-$DEFAULT_EXE_URL}"
    OUT="${3:-/tmp/win10-momoyu-v040.png}"
    "$0" install "$URL"
    "$0" launch "--friends"
    sleep 4
    "$0" status
    "$0" screenshot "$OUT"
    echo "[win-qa] Full Windows 10 E2E verification complete: $OUT"
    ;;

  *)
    echo "Usage: $0 {ping|install [url]|launch [args]|status|screenshot [out.png]|verify [url] [out.png]}" >&2
    exit 1
    ;;
esac
