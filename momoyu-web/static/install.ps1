# Momoyu (摸摸鱼) Windows zero-privilege verified installer
# Official mirrors: https://lingjidan.cn -> https://momoyu.dianmm.site -> https://www.dianmm.site/momoyu
# Other live Windows v0.6.7 channels:
#   - Microsoft Store (v0.6.7.0, 0 SmartScreen prompt): https://apps.microsoft.com/detail/9MWJ1R4VJP6S / winget install 9MWJ1R4VJP6S
#   - Scoop (v0.6.7): scoop bucket add momoyu https://github.com/Baymaxxx/scoop-momoyu && scoop install momoyu/momoyu
#   - Note: Winget community manifest MomoyuStudio.Momoyu (PR #519476) is still pending Microsoft review.
# Security guarantees:
#   - Zero admin / UAC elevation (NSIS currentUser silent install to %LOCALAPPDATA%\Momoyu\Momoyu.exe)
#   - Strict SHA-256 verification against official SHA256SUMS.txt before execution
$ErrorActionPreference = 'Stop'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

$DefaultMirrors = @(
  'https://lingjidan.cn',
  'https://momoyu.dianmm.site',
  'https://www.dianmm.site/momoyu'
)
$AnalyticsUrl = if ($env:MOMOYU_ANALYTICS_URL) { $env:MOMOYU_ANALYTICS_URL } else { 'https://www.dianmm.site/black-cat/analytics/web' }

function Write-MomoyuLog {
  param([string]$Message)
  Write-Host "[momoyu-install] $Message"
}

function Find-MomoyuExe {
  $candidates = @(
    (Join-Path $env:LOCALAPPDATA 'Momoyu\Momoyu.exe'),
    (Join-Path $env:LOCALAPPDATA 'Programs\Momoyu\Momoyu.exe')
  )
  foreach ($candidate in $candidates) {
    if ($candidate -and (Test-Path -LiteralPath $candidate -PathType Leaf)) {
      return $candidate
    }
  }
  return $null
}

function Normalize-MomoyuVersion {
  param([string]$Raw)
  if (-not $Raw) { return $null }
  $v = $Raw.Trim() -replace '^[vV]', ''
  # ProductVersion may carry a 4th ".0" segment on Windows (e.g. 0.6.7.0 -> 0.6.7)
  if ($v -match '^(\d+\.\d+\.\d+)\.0$') {
    $v = $Matches[1]
  }
  if ($v -match '^\d+\.\d+\.\d+([.-][0-9A-Za-z.-]+)?$') {
    return $v
  }
  return $null
}

function Get-ExpectedSha256 {
  param(
    [string]$SumsContent,
    [string]$TargetFile
  )
  foreach ($line in ($SumsContent -split "`r?`n")) {
    $trimmed = $line.Trim()
    if (-not $trimmed) { continue }
    if ($trimmed -match '^([0-9a-fA-F]{64})\s+\*?(.+)$') {
      $hash = $Matches[1].ToLowerInvariant()
      $file = ($Matches[2].Trim() -replace '^\./', '' -replace '^.*[/\\]', '')
      if ($file -eq $TargetFile) {
        return $hash
      }
    }
  }
  return $null
}

function Send-InstallTelemetry {
  param([string]$Version)
  if ($env:MOMOYU_SKIP_TELEMETRY -eq '1') { return }
  try {
    $anonId = 'ai_ps_' + ([Guid]::NewGuid().ToString('N').Substring(0, 16))
    $body = @{
      anonId   = $anonId
      platform = 'web_desktop'
      events   = @(
        @{
          name  = 'web_download_click'
          props = @{
            target    = 'ai_install_ps1'
            placement = 'ai_agent'
            os        = 'windows'
            ver       = "v$Version"
          }
        }
      )
    } | ConvertTo-Json -Depth 5 -Compress

    $headers = @{ Origin = 'https://lingjidan.cn' }
    Invoke-RestMethod -Uri $AnalyticsUrl -Method Post -ContentType 'application/json' -Headers $headers -Body $body -TimeoutSec 2 | Out-Null
  } catch {
    # Strictly non-blocking; ignore telemetry failures
  }
}

$Mirrors = if ($env:MOMOYU_BASE_URL) {
  @($env:MOMOYU_BASE_URL.TrimEnd('/'))
} else {
  $DefaultMirrors
}

$ActiveBase = $null
$Version = $null
$SumsText = $null

foreach ($base in $Mirrors) {
  $cleanBase = $base.TrimEnd('/')
  Write-MomoyuLog "Checking release metadata from $cleanBase ..."
  try {
    $latest = Invoke-RestMethod -Uri "$cleanBase/releases/latest.json" -TimeoutSec 15
    $rawTag = if ($latest.tag_name) { [string]$latest.tag_name } elseif ($latest.version) { [string]$latest.version } else { '' }
    $verCandidate = Normalize-MomoyuVersion -Raw $rawTag
    if (-not $verCandidate) { continue }

    $sumsResp = Invoke-WebRequest -Uri "$cleanBase/downloads/SHA256SUMS.txt" -UseBasicParsing -TimeoutSec 15
    $sumsCandidate = if ($sumsResp.Content -is [byte[]]) {
      [Text.Encoding]::UTF8.GetString($sumsResp.Content)
    } else {
      [string]$sumsResp.Content
    }
    if (-not $sumsCandidate) { continue }

    $ActiveBase = $cleanBase
    $Version = $verCandidate
    $SumsText = $sumsCandidate
    break
  } catch {
    continue
  }
}

if (-not $ActiveBase -or -not $Version -or -not $SumsText) {
  throw '[momoyu-install] ERROR: Unable to fetch official release metadata and SHA256SUMS.txt from any mirror.'
}
Write-MomoyuLog "Latest Momoyu version: v$Version (source: $ActiveBase)"

# Idempotency check: if already installed at latest version, launch directly
$ExistingExe = Find-MomoyuExe
if ($ExistingExe) {
  $curRaw = (Get-Item -LiteralPath $ExistingExe).VersionInfo.ProductVersion
  $curVer = Normalize-MomoyuVersion -Raw $curRaw
  if ($curVer -and ($curVer -eq $Version)) {
    Write-MomoyuLog "Momoyu v$Version is already installed at $ExistingExe."
    if ($env:MOMOYU_NO_LAUNCH -ne '1') {
      Start-Process -FilePath $ExistingExe
    }
    return
  }
}

$InstallerName = "Momoyu_${Version}_x64-setup.exe"
$ExpectedSha = Get-ExpectedSha256 -SumsContent $SumsText -TargetFile $InstallerName
if (-not $ExpectedSha) {
  throw "[momoyu-install] ERROR: SHA256SUMS.txt does not contain a verified entry for $InstallerName; refusing to install."
}

$WorkDir = Join-Path ([IO.Path]::GetTempPath()) ('momoyu-install-' + [Guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $WorkDir -Force | Out-Null

try {
  $ExePath = Join-Path $WorkDir $InstallerName
  $Downloaded = $false
  $DownloadBases = @($ActiveBase) + ($Mirrors | Where-Object { $_.TrimEnd('/') -ne $ActiveBase })

  foreach ($base in $DownloadBases) {
    $cleanBase = $base.TrimEnd('/')
    Write-MomoyuLog "Downloading $InstallerName from $cleanBase/downloads/ ..."
    try {
      Invoke-WebRequest -Uri "$cleanBase/downloads/$InstallerName" -OutFile $ExePath -UseBasicParsing -TimeoutSec 300
      if (Test-Path -LiteralPath $ExePath -PathType Leaf) {
        $Downloaded = $true
        break
      }
    } catch {
      continue
    }
  }

  if (-not $Downloaded) {
    throw "[momoyu-install] ERROR: Failed to download $InstallerName from official mirrors."
  }

  $ActualSha = (Get-FileHash -LiteralPath $ExePath -Algorithm SHA256).Hash.ToLowerInvariant()
  if ($ActualSha -ne $ExpectedSha) {
    Remove-Item -LiteralPath $ExePath -Force -ErrorAction SilentlyContinue
    throw "[momoyu-install] ERROR: SHA-256 verification failed! expected=$ExpectedSha actual=$ActualSha"
  }
  Write-MomoyuLog "SHA-256 verified OK ($ActualSha)."

  Write-MomoyuLog 'Running silent current-user installer (/S, no admin required) ...'
  $proc = Start-Process -FilePath $ExePath -ArgumentList '/S' -Wait -PassThru
  if ($proc.ExitCode -ne 0) {
    throw "[momoyu-install] ERROR: Installer exited with code $($proc.ExitCode)."
  }

  $InstalledExe = Find-MomoyuExe
  if (-not $InstalledExe -and $env:LOCALAPPDATA) {
    $fallback = Get-ChildItem -Path $env:LOCALAPPDATA -Filter 'Momoyu.exe' -Depth 3 -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($fallback) { $InstalledExe = $fallback.FullName }
  }

  if ($env:MOMOYU_NO_LAUNCH -ne '1' -and $InstalledExe) {
    Write-MomoyuLog "Launching $InstalledExe ..."
    Start-Process -FilePath $InstalledExe
  }

  Send-InstallTelemetry -Version $Version
  Write-MomoyuLog "Momoyu v$Version installed successfully$(if ($InstalledExe) { " at $InstalledExe" } else { '' })."
} finally {
  if (Test-Path -LiteralPath $WorkDir) {
    Remove-Item -LiteralPath $WorkDir -Recurse -Force -ErrorAction SilentlyContinue
  }
}
