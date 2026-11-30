# ============================================================
#  check-update.ps1 —— 客户端：启动游戏前检查最新版本并增量更新
#  由 launch-game.ps1 自动调用；也可以双击「检查更新.bat」手动跑。
#  · 本机版本号记录在 update-build.txt
#  · 远端清单：Release 资产 mc-anime-update.json
#  · 更新内容：manifest.patch 指向的增量 zip（路径相对安装根目录）
#  一切失败都只提示、不阻断游戏启动。
# ============================================================
param(
    [string]$Root = '',
    [string]$ManifestUrl = 'https://github.com/belfry2023/mc-anime/releases/download/v1.0.0/mc-anime-update.json',
    [switch]$Force,
    [switch]$NoPrompt,
    [switch]$Quiet
)

$ErrorActionPreference = 'Continue'

if (-not $Root) { $Root = $PSScriptRoot }
$Root = (Resolve-Path $Root).Path

function Say([string]$text, [string]$color = 'Gray') {
    if (-not $Quiet) { Write-Host $text -ForegroundColor $color }
}

function Get-Sha256([string]$path) {
    return (Get-FileHash -Path $path -Algorithm SHA256 -ErrorAction Stop).Hash.ToUpperInvariant()
}

function Download-File([string]$url, [string]$dest) {
    if (Test-Path $dest) { Remove-Item $dest -Force -ErrorAction SilentlyContinue }
    $ok = $false
    if ($url -notmatch '^https?://') {
        if (Test-Path $url) { Copy-Item $url $dest -Force; return (Test-Path $dest) }
        return $false
    }
    try {
        Import-Module BitsTransfer -ErrorAction Stop
        Start-BitsTransfer -Source $url -Destination $dest -ErrorAction Stop
        $ok = Test-Path $dest
    } catch { $ok = $false }
    if (-not $ok) {
        try {
            $old = $ProgressPreference
            $ProgressPreference = 'SilentlyContinue'
            Invoke-WebRequest -Uri $url -OutFile $dest -UseBasicParsing -TimeoutSec 300 -ErrorAction Stop
            $ProgressPreference = $old
            $ok = Test-Path $dest
        } catch { $ok = $false }
    }
    return $ok
}

Say '=============================================' 'Cyan'
Say '  mc-anime 版本检查' 'Cyan'
Say '=============================================' 'Cyan'

# ---------- 本地版本 ----------
$localBuild = ''
foreach ($name in @('update-build.txt', 'installed-build.txt')) {
    $f = Join-Path $Root $name
    if (Test-Path $f) { $localBuild = (Get-Content $f -Raw).Trim(); break }
}
Say ("本机版本：" + $(if ($localBuild) { $localBuild } else { '（未记录，视为旧版本）' }))

# ---------- 取清单 ----------
$manifestText = $null
try {
    if ($ManifestUrl -match '^https?://') {
        $wc = New-Object System.Net.WebClient
        $wc.Headers.Add('User-Agent', 'mc-anime-check-update')
        $wc.Encoding = [System.Text.Encoding]::UTF8
        $manifestText = $wc.DownloadString($ManifestUrl)
    } elseif (Test-Path $ManifestUrl) {
        $manifestText = [System.IO.File]::ReadAllText($ManifestUrl, [System.Text.Encoding]::UTF8)
    }
} catch {
    Say '无法连接更新服务器（可能网络受限），跳过本次更新。' 'Yellow'
    exit 0
}

if (-not $manifestText) {
    Say '没有取到更新清单，跳过。' 'Yellow'
    exit 0
}

try { $manifest = $manifestText | ConvertFrom-Json } catch {
    Say '更新清单格式异常，跳过。' 'Yellow'
    exit 0
}

if (-not $manifest.build) { Say '更新清单缺少版本号，跳过。' 'Yellow'; exit 0 }

if (-not $Force -and $localBuild -eq $manifest.build) {
    Say ("已是最新版本（" + $manifest.build + "）") 'Green'
    exit 0
}

$notes = ''
if ($manifest.notes) { $notes = $manifest.notes }
$fileCount = 0
if ($manifest.files) { $fileCount = @($manifest.files).Count }
$kb = 0
if ($manifest.patch_bytes) { $kb = [math]::Round([double]$manifest.patch_bytes / 1024, 1) }

Write-Host ''
Write-Host '---------------------------------------------' -ForegroundColor DarkCyan
Write-Host ("发现新版本：" + $manifest.build) -ForegroundColor Cyan
if ($localBuild) { Write-Host ("当前版本：" + $localBuild) }
if ($notes) { Write-Host ("更新内容：" + $notes) }
Write-Host ("更新包大小：" + $kb + " KB，共 " + $fileCount + " 个文件") 
Write-Host '---------------------------------------------' -ForegroundColor DarkCyan
Write-Host ''

if ($NoPrompt) {
    Say '（启动器检测模式：只提示，不自动更新）' 'Yellow'
    Say '想更新就双击文件夹里的「检查更新.bat」。' 'Yellow'
    $host.UI.RawUI.FlushInputBuffer()
    exit 0
}

$answer = Read-Host '现在更新吗？(Y/n)'
if ($answer -and $answer.Trim() -notmatch '^(y|Y|yes|YES|)$') {
    Say '已跳过更新。' 'Yellow'
    exit 0
}

# ---------- 下载补丁 ----------
if (-not $manifest.patch) { Say '清单里没有补丁文件名，跳过。' 'Yellow'; exit 0 }
if ($ManifestUrl -match '^https?://') {
    $patchUrl = ($ManifestUrl -replace '/[^/]+$', '') + '/' + $manifest.patch
} else {
    $patchUrl = Join-Path (Split-Path -Parent $ManifestUrl) $manifest.patch
}
$tmpZip = Join-Path $env:TEMP ('mc-anime-patch-' + $manifest.build + '.zip')
Say ("下载：" + $manifest.patch)
if (-not (Download-File $patchUrl $tmpZip)) {
    Say '下载失败（网络受限？）。可稍后重试，或找朋友直接拷补丁包。' 'Red'
    exit 0
}

if ($manifest.patch_sha256) {
    $want = ([string]$manifest.patch_sha256).ToUpperInvariant()
    $got = Get-Sha256 $tmpZip
    if ($want -ne $got) {
        Say ("校验失败：期望 " + $want.Substring(0, 12) + "… 实际 " + $got.Substring(0, 12) + "…，已放弃更新。") 'Red'
        Remove-Item $tmpZip -Force -ErrorAction SilentlyContinue
        exit 0
    }
    Say '文件校验通过' 'Green'
}

# ---------- 解压覆盖 ----------
$tar = Join-Path $env:SystemRoot 'System32\tar.exe'
$ok = $false
if (Test-Path $tar) {
    & $tar -x -f $tmpZip -C $Root 2>&1 | Out-Null
    $ok = ($LASTEXITCODE -eq 0)
}
if (-not $ok) {
    try {
        Add-Type -AssemblyName System.IO.Compression.FileSystem
        [System.IO.Compression.ZipFile]::ExtractToDirectory($tmpZip, $Root)
        $ok = $true
    } catch {
        Say ('解压失败：' + $_.Exception.Message) 'Red'
        exit 0
    }
}
Say '文件已覆盖' 'Green'

# ---------- 删除清单里标记要删的文件 ----------
if ($manifest.deleted) {
    $n = 0
    foreach ($rel in @($manifest.deleted)) {
        $abs = Join-Path $Root ($rel -replace '/', '\')
        if (Test-Path $abs) {
            Remove-Item $abs -Force -Recurse -ErrorAction SilentlyContinue
            $n++
        }
    }
    if ($n -gt 0) { Say ("清理旧文件 " + $n + " 个") 'Gray' }
}

# ---------- 记录版本 ----------
[System.IO.File]::WriteAllText((Join-Path $Root 'update-build.txt'), $manifest.build, (New-Object System.Text.UTF8Encoding($false)))
$logLine = (Get-Date).ToString('yyyy-MM-dd HH:mm:ss') + "  " + $localBuild + " -> " + $manifest.build + "  files=" + $fileCount + "  " + $notes
Add-Content -Path (Join-Path $Root 'update-log.txt') -Value $logLine -Encoding UTF8
Remove-Item $tmpZip -Force -ErrorAction SilentlyContinue

Write-Host ''
Write-Host ("更新完成：现在版本 " + $manifest.build) -ForegroundColor Green
Write-Host '如果是刚在启动前更新的，游戏会按新版本启动；已经开着游戏的话重启一次即可。' -ForegroundColor Gray
Write-Host ''
exit 0
