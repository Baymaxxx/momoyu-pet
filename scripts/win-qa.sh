#!/usr/bin/env bash
# 摸摸鱼 Momoyu — Windows 10/11 原生 SSH 自动化装包、交互启动与无损截屏验收脚本
# 前置：已配通 ~/.ssh/config 的 `Host win10`（参考 scripts/win10-enable-ssh.ps1）
set -euo pipefail

HOST="${WIN_SSH_HOST:-win10}"
CMD="${1:-verify}"
DEFAULT_EXE_URL="https://www.dianmm.site/momoyu/downloads/Momoyu_0.4.0_x64-setup.exe"

run_ps() {
  local script="$1"
  local encoded
  encoded=$(printf '%s' "$script" | iconv -f UTF-8 -t UTF-16LE | base64 | tr -d '\n')
  ssh -o ConnectTimeout=8 "$HOST" "powershell -NoProfile -NonInteractive -EncodedCommand $encoded"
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
      Write-Host \"Downloaded: \$dst (\$size bytes)\"
      \$p = Start-Process -FilePath \$dst -ArgumentList '/S' -Wait -PassThru
      Write-Host \"Installer exit code: \$(\$p.ExitCode)\"
      if (\$p.ExitCode -ne 0) { exit \$p.ExitCode }
      \$exe = Join-Path \$env:LOCALAPPDATA 'Momoyu\\Momoyu.exe'
      if (!(Test-Path \$exe)) {
        \$exe = (Get-ChildItem -Path \$env:LOCALAPPDATA -Filter 'Momoyu.exe' -Recurse -ErrorAction SilentlyContinue | Select-Object -First 1).FullName
      }
      Write-Host \"Installed binary: \$exe\"
      if (\$exe) { (Get-Item \$exe).VersionInfo | Select-Object FileVersion, ProductVersion | Format-List }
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
      schtasks /Delete /TN \$taskName /F 2>\$null | Out-Null
      \$cmd = '\"' + \$exe + '\" $ARGS'
      schtasks /Create /TN \$taskName /TR \$cmd /SC ONCE /ST 00:00 /RL LIMITED /F | Out-Null
      schtasks /Run /TN \$taskName | Out-Null
      Start-Sleep -Seconds 4
      schtasks /Delete /TN \$taskName /F 2>\$null | Out-Null
      Get-Process -Name 'Momoyu' -ErrorAction SilentlyContinue | Select-Object Id, ProcessName, MainWindowTitle, WorkingSet64 | Format-Table -AutoSize
    "
    ;;

  status)
    echo "[win-qa] Inspecting Momoyu process & network request health on $HOST..."
    run_ps "
      Write-Host '=== Processes ==='
      Get-Process -Name 'Momoyu' -ErrorAction SilentlyContinue | Select-Object Id, ProcessName, MainWindowTitle, @{n='MB';e={[math]::Round(\$_.WorkingSet64/1MB,1)}} | Format-Table -AutoSize
      Write-Host '=== Active curl count (should be <= 2) ==='
      (Get-Process -Name 'curl' -ErrorAction SilentlyContinue | Measure-Object).Count
      Write-Host '=== AppData tmp residual count ==='
      \$tmp = Join-Path \$env:APPDATA 'momoyu-pet\\tmp'
      if (Test-Path \$tmp) { (Get-ChildItem \$tmp | Measure-Object).Count } else { 0 }
      Write-Host '=== Installed FileVersion ==='
      \$exe = Join-Path \$env:LOCALAPPDATA 'Momoyu\\Momoyu.exe'
      if (Test-Path \$exe) { (Get-Item \$exe).VersionInfo.ProductVersion }
    "
    ;;

  screenshot)
    OUT="${2:-/tmp/win10-momoyu-qa.png}"
    echo "[win-qa] Capturing interactive desktop screenshot on $HOST -> $OUT..."
    run_ps "
      \$ErrorActionPreference = 'Stop'
      \$ps1 = Join-Path \$env:TEMP 'momoyu_shot.ps1'
      \$outPng = Join-Path \$env:TEMP 'momoyu_qa_shot.png'
      Remove-Item -Force -ErrorAction SilentlyContinue \$outPng
      @'
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
\$bounds = [System.Windows.Forms.SystemInformation]::VirtualScreen
\$bmp = New-Object System.Drawing.Bitmap \$bounds.Width, \$bounds.Height
\$gfx = [System.Drawing.Graphics]::FromImage(\$bmp)
\$gfx.CopyFromScreen(\$bounds.Location, [System.Drawing.Point]::Empty, \$bounds.Size)
\$bmp.Save('__OUT__', [System.Drawing.Imaging.ImageFormat]::Png)
\$gfx.Dispose()
\$bmp.Dispose()
'@.Replace('__OUT__', \$outPng) | Set-Content -Encoding UTF8 \$ps1
      \$taskName = 'MomoyuQA_Shot'
      schtasks /Delete /TN \$taskName /F 2>\$null | Out-Null
      schtasks /Create /TN \$taskName /TR \"powershell -NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File \`\"\$ps1\`\"\" /SC ONCE /ST 00:00 /RL LIMITED /F | Out-Null
      schtasks /Run /TN \$taskName | Out-Null
      for (\$i = 0; \$i -lt 15; \$i++) {
        if (Test-Path \$outPng) { break }
        Start-Sleep -Milliseconds 400
      }
      schtasks /Delete /TN \$taskName /F 2>\$null | Out-Null
      if (!(Test-Path \$outPng)) { throw 'Screenshot file was not created (is user logged into Windows desktop?)' }
      Write-Host \"Saved remote screenshot: \$outPng (\$( (Get-Item \$outPng).Length ) bytes)\"
    "
    REMOTE_TEMP=$(ssh "$HOST" 'powershell -NoProfile -Command "$env:TEMP"' | tr -d '\r\n')
    scp "$HOST:${REMOTE_TEMP}/momoyu_qa_shot.png" "$OUT"
    ls -lh "$OUT"
    ;;

  verify)
    URL="${2:-$DEFAULT_EXE_URL}"
    OUT="${3:-/tmp/win10-momoyu-v040.png}"
    "$0" install "$URL"
    "$0" launch "--friends"
    sleep 3
    "$0" status
    "$0" screenshot "$OUT"
    echo "[win-qa] Full Windows 10 E2E verification complete: $OUT"
    ;;

  *)
    echo "Usage: $0 {ping|install [url]|launch [args]|status|screenshot [out.png]|verify [url] [out.png]}" >&2
    exit 1
    ;;
esac
