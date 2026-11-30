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

# PowerShell 5.1 默认可能不走 TLS 1.2/1.3，GitHub 与镜像都会握手失败。
try {
    [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12 -bor [Net.SecurityProtocolType]::Tls11 -bor [Net.SecurityProtocolType]::Tls
} catch { }

if (-not $Root) { $Root = $PSScriptRoot }
$Root = (Resolve-Path $Root).Path

function Say([string]$text, [string]$color = 'Gray') {
    if (-not $Quiet) { Write-Host $text -ForegroundColor $color }
}

function Get-Sha256([string]$path) {
    return (Get-FileHash -Path $path -Algorithm SHA256 -ErrorAction Stop).Hash.ToUpperInvariant()
}

# GitHub 直连在国内经常被阻断，这里准备几个镜像前缀做容错（空串＝直连）。
$MirrorBase = @(
    '',
    'https://gh-proxy.com/',
    'https://ghfast.top/',
    'https://hk.gh-proxy.com/'
)

function Get-MirrorOrder([string]$preferred) {
    $list = New-Object System.Collections.ArrayList
    if ($preferred) { [void]$list.Add($preferred) }
    foreach ($m in $MirrorBase) { if ($m -ne $preferred) { [void]$list.Add($m) } }
    return $list
}

function Get-CurlPath {
    $c = Join-Path $env:SystemRoot 'System32\curl.exe'
    if (Test-Path $c) { return $c }
    return 'curl.exe'
}

# .NET 的 TLS 栈在本机对 github 常报「基础连接已经关闭」，curl.exe 反而正常，所以优先用 curl。
function Get-TextViaCurl([string]$url) {
    try {
        $c = Get-CurlPath
        $out = & $c -sS -L --max-time 30 $url 2>$null
        if ($LASTEXITCODE -eq 0 -and $out) { return ([string]::Join("`n", @($out))) }
    } catch { }
    return $null
}

function Get-TextViaOther([string]$url) {
    try {
        $oldP = $ProgressPreference
        $ProgressPreference = 'SilentlyContinue'
        $resp = Invoke-WebRequest -Uri $url -UseBasicParsing -TimeoutSec 20 -ErrorAction Stop
        $ProgressPreference = $oldP
        if ($resp.Content) { return [string]$resp.Content }
    } catch { $ProgressPreference = $oldP }
    try {
        $wc = New-Object System.Net.WebClient
        $wc.Headers.Add('User-Agent', 'mc-anime-check-update')
        $wc.Encoding = [System.Text.Encoding]::UTF8
        return $wc.DownloadString($url)
    } catch { }
    return $null
}

# 镜像偶尔会回一页 HTML（加载中/错误页），把正文里第一个 { 到最后一个 } 抠出来再解析。
function ConvertTo-Manifest([string]$txt) {
    if (-not $txt) { return $null }
    $i = $txt.IndexOf('{')
    $j = $txt.LastIndexOf('}')
    if ($i -lt 0 -or $j -le $i) { return $null }
    $s = $txt.Substring($i, $j - $i + 1)
    try { return ($s | ConvertFrom-Json) } catch { return $null }
}

function Download-File([string]$url, [string]$dest, [string]$preferred = '') {
    if (Test-Path $dest) { Remove-Item $dest -Force -ErrorAction SilentlyContinue }
    if ($url -notmatch '^https?://') {
        if (Test-Path $url) { Copy-Item $url $dest -Force; return (Test-Path $dest) }
        return $false
    }
    foreach ($pfx in Get-MirrorOrder $preferred) {
        $u = $pfx + $url
        if ($pfx) { Say ("  镜像源：" + $pfx) 'DarkGray' }
        # 1) curl.exe（最可靠）
        try {
            $c = Get-CurlPath
            & $c -sS -L --max-time 300 --retry 1 -o $dest $u 2>$null | Out-Null
            if ((Test-Path $dest) -and (Get-Item $dest).Length -gt 0) { return $true }
        } catch { }
        # 2) BITS
        try {
            Import-Module BitsTransfer -ErrorAction Stop
            Start-BitsTransfer -Source $u -Destination $dest -ErrorAction Stop
            if ((Test-Path $dest) -and (Get-Item $dest).Length -gt 0) { return $true }
        } catch { }
        # 3) Invoke-WebRequest
        try {
            $old = $ProgressPreference
            $ProgressPreference = 'SilentlyContinue'
            Invoke-WebRequest -Uri $u -OutFile $dest -UseBasicParsing -TimeoutSec 300 -ErrorAction Stop
            $ProgressPreference = $old
            if ((Test-Path $dest) -and (Get-Item $dest).Length -gt 0) { return $true }
        } catch { $ProgressPreference = $old }
        Start-Sleep -Milliseconds 500
    }
    return $false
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

# ---------- 取清单（直连失败自动换镜像；拿到非 JSON 内容也算失败，换下一个源重试） ----------
$manifest = $null
$usedMirror = ''
if ($ManifestUrl -match '^https?://') {
    $stamp = [DateTimeOffset]::UtcNow.ToUnixTimeSeconds()
    # GitHub 的 Release 下载链接会被 CDN / 镜像缓存几分钟，加时间戳强制取最新清单。
    $fetchUrl = $ManifestUrl + $(if ($ManifestUrl -match '\?') { '&' } else { '?' }) + 't=' + $stamp
    foreach ($pfx in Get-MirrorOrder '') {
        $u = $pfx + $fetchUrl
        for ($attempt = 0; $attempt -lt 2; $attempt++) {
            foreach ($txt in @((Get-TextViaCurl $u), (Get-TextViaOther $u))) {
                $obj = ConvertTo-Manifest $txt
                if ($obj -and $obj.build) {
                    $manifest = $obj
                    $usedMirror = $pfx
                    break
                }
            }
            if ($manifest) { break }
            Start-Sleep -Milliseconds 700
        }
        if ($manifest) { break }
    }
    if ($manifest -and $usedMirror) { Say ("（已通过镜像取到清单：" + $usedMirror + "）") 'DarkGray' }
} elseif (Test-Path $ManifestUrl) {
    $manifest = ConvertTo-Manifest ([System.IO.File]::ReadAllText($ManifestUrl, [System.Text.Encoding]::UTF8))
}

if (-not $manifest) {
    Say '无法连接更新服务器（GitHub 直连和镜像都没拿到有效清单），跳过本次更新。' 'Yellow'
    Say '可以稍后重试，或双击「检查更新.bat」。' 'Yellow'
    exit 0
}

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
if (-not (Download-File $patchUrl $tmpZip $usedMirror)) {
    Say '下载失败（GitHub 直连和镜像都不通）。可稍后重试，或让朋友直接把补丁包发给你。' 'Red'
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
