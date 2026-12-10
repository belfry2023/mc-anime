# ============================================================
#  check-update.ps1 —— 客户端：启动游戏前检查最新版本并自动更新
#  由 launch-game.ps1 自动调用；也可以双击「检查更新.bat」手动跑。
#  · 本机版本号记录在 update-build.txt
#  · 远端清单：Release 资产 mc-anime-update.json
#  · manifest.patch    → 增量补丁 zip（小文件，路径相对安装根目录）
#  · manifest.modpacks → 额外内容包数组（模组包等大文件，按 id+version 记录到
#                        game\.minecraft\modpacks\<id>.json，装过就不重复下）
#  一切失败都只提示、不阻断游戏启动。
# ============================================================
param(
    [string]$Root = '',
    [string]$ManifestUrl = 'https://mc-anime.oss-cn-hangzhou.aliyuncs.com/mc-anime-update.json',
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

# 屏幕照常打印，同时把所有提示追加到 run-log.txt —— 窗口被关掉也还能事后查
$script:mkLogPath = Join-Path $Root 'run-log.txt'
$script:mkLastCurlCode = 0

# 共享写：允许别的进程（另一个启动器实例、游戏窗口）同时拥有这个文件句柄。
# 直接用 Add-Content 会在文件被占用时抛「正由另一进程使用」，这里改 FileShare.ReadWrite。
function Append-Shared([string]$path, [string]$text) {
    if (-not $path) { return }
    $bytes = [System.Text.Encoding]::UTF8.GetBytes($text + "`r`n")
    for ($i = 0; $i -lt 4; $i++) {
        try {
            $fs = [System.IO.File]::Open($path, [System.IO.FileMode]::Append, [System.IO.FileAccess]::Write, [System.IO.FileShare]::ReadWrite)
            try { $fs.Write($bytes, 0, $bytes.Length) } finally { $fs.Dispose() }
            return
        } catch {
            Start-Sleep -Milliseconds 150
        }
    }
}

function Say([string]$text, [string]$color = 'Gray') {
    if (-not $Quiet) { Write-Host $text -ForegroundColor $color }
    Append-Shared $script:mkLogPath ('[' + (Get-Date -Format 'HH:mm:ss') + '] ' + $text)
}

function Get-Sha256([string]$path) {
    return (Get-FileHash -Path $path -Algorithm SHA256 -ErrorAction Stop).Hash.ToUpperInvariant()
}

function Format-MB([double]$bytes) {
    if ($bytes -ge 1MB) { return ([math]::Round($bytes / 1MB, 1).ToString() + ' MB') }
    return ([math]::Round($bytes / 1KB, 1).ToString() + ' KB')
}

# 更新源：国内优先走阿里云 OSS（直连、有进度、不用翻墙），OSS 挂了再回退 GitHub 镜像。
# 'OSS' 是特殊标记：表示 https://mc-anime.oss-cn-hangzhou.aliyuncs.com 下的同名文件；
# 其余是 GitHub 加速前缀（空串＝直连 github）。实测 2026-12-01：OSS 上传 12.8MB/s；
# gh-proxy.com <1s、hk.gh-proxy.com ≈1.5s；ghfast.top / ghproxy.net / gh.llkk.cc 已失效。
$OssRoot = 'https://mc-anime.oss-cn-hangzhou.aliyuncs.com'
$GithubRoot = 'https://github.com/belfry2023/mc-anime/releases/download/v1.0.0'
$MirrorBase = @(
    'OSS',
    'https://gh-proxy.com/',
    'https://hk.gh-proxy.com/',
    '',
    'https://ghfast.top/'
)

# 把「源标记 + 文件名/完整 URL」翻译成真正要请求的地址。
# OSS 源请求 OSS；GitHub 镜像源遇到 OSS 地址时自动换成同名的 GitHub 资产。
function Get-SourceUrl([string]$pfx, [string]$url) {
    $name = ($url -split '/')[-1]
    if ($pfx -eq 'OSS') {
        if ($url -like ($OssRoot + '/*')) { return $url }
        return ($OssRoot + '/' + $name)
    }
    if ($url -like ($OssRoot + '/*')) {
        return ($pfx + $GithubRoot + '/' + $name)
    }
    return ($pfx + $url)
}

# 本次运行中已经失败的镜像记下来，避免每个文件都白等一次超时。
$script:mkBadMirrors = New-Object System.Collections.ArrayList

function Get-MirrorOrder([string]$preferred) {
    $list = New-Object System.Collections.ArrayList
    if ($preferred -and -not $script:mkBadMirrors.Contains($preferred)) { [void]$list.Add($preferred) }
    foreach ($m in $MirrorBase) {
        if ($m -eq $preferred) { continue }
        if ($script:mkBadMirrors.Contains($m)) { continue }
        [void]$list.Add($m)
    }
    return $list
}

function Mark-BadMirror([string]$prefix) {
    if ($null -eq $prefix) { return }
    if (-not $script:mkBadMirrors.Contains($prefix)) {
        [void]$script:mkBadMirrors.Add($prefix)
    }
}

function Get-CurlPath {
    $c = Join-Path $env:SystemRoot 'System32\curl.exe'
    if (Test-Path $c) { return $c }
    return 'curl.exe'
}

# .NET 的 TLS 栈在本机对 github 常报「基础连接已经关闭」，curl.exe 反而正常，所以优先用 curl。
function Get-TextViaCurl([string]$url, [int]$TimeoutSec = 10, [int]$ConnectSec = 8, [switch]$ForceV4, [string]$Resolve = '') {
    try {
        $c = Get-CurlPath
        $cargs = New-Object System.Collections.ArrayList
        if ($ForceV4) { [void]$cargs.Add('-4') }
        if ($Resolve) { [void]$cargs.Add('--resolve'); [void]$cargs.Add($Resolve) }
        [void]$cargs.Add('-sS'); [void]$cargs.Add('-L')
        [void]$cargs.Add('--max-time'); [void]$cargs.Add([string]$TimeoutSec)
        [void]$cargs.Add('--connect-timeout'); [void]$cargs.Add([string]$ConnectSec)
        [void]$cargs.Add($url)
        # 关键：不要用管道接 curl 的 stdout —— PowerShell 5.1 会按系统 ANSI(GBK) 解码，
        # UTF-8 的中文会被读成乱码，甚至把后面的引号吃掉，导致清单「不是合法 JSON」。
        # 一律先落地成文件，再用 UTF-8 读回来。
        $tmp = Join-Path ([System.IO.Path]::GetTempPath()) ('mk_curl_' + [guid]::NewGuid().ToString('N') + '.txt')
        [void]$cargs.Add('-o'); [void]$cargs.Add($tmp)
        [void]$cargs.Add($url)
        $null = & $c @cargs 2>$null
        $script:mkLastCurlCode = $LASTEXITCODE
        if ($LASTEXITCODE -eq 0 -and (Test-Path $tmp)) {
            $text = [System.IO.File]::ReadAllText($tmp, [System.Text.Encoding]::UTF8)
            Remove-Item $tmp -ErrorAction SilentlyContinue
            if ($text) { return $text }
        }
        Remove-Item $tmp -ErrorAction SilentlyContinue
    } catch { $script:mkLastCurlCode = -1 }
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
        $u = Get-SourceUrl $pfx $url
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
        Mark-BadMirror $pfx
        Start-Sleep -Milliseconds 500
    }
    return $false
}

# 大文件（模组包几十~几百 MB）：允许断点续传，curl 优先级最高。
function Download-Big([string]$url, [string]$dest, [string]$preferred = '') {
    if ($url -notmatch '^https?://') {
        if (Test-Path $url) { Copy-Item $url $dest -Force; return (Test-Path $dest) }
        return $false
    }
    foreach ($pfx in Get-MirrorOrder $preferred) {
        $u = Get-SourceUrl $pfx $url
        if ($pfx) { Say ("  镜像源：" + $pfx) 'DarkGray' }
        try {
            $c = Get-CurlPath
            # -C - 断点续传；--progress-bar 让用户看得到进度；--speed-time/--speed-limit 让卡住的连接自动放弃并续传
            # （旧版没有速度兜底：一旦镜像卡住就会一直挂着，看起来像"下载半小时没动"）
            & $c -L --progress-bar --max-time 3600 --retry 2 --retry-delay 3 --speed-time 60 --speed-limit 10240 -C - -o $dest $u
            $code = $LASTEXITCODE
            Write-Host ''
            if ((Test-Path $dest) -and (Get-Item $dest).Length -gt 0 -and ($code -eq 0 -or $code -eq 33)) { return $true }
        } catch { }
        Mark-BadMirror $pfx
        Start-Sleep -Milliseconds 800
    }
    return $false
}

function Test-ExtractZip([string]$zip, [string]$target) {
    $tar = Join-Path $env:SystemRoot 'System32\tar.exe'
    if (Test-Path $tar) {
        & $tar -x -f $zip -C $target 2>&1 | Out-Null
        if ($LASTEXITCODE -eq 0) { return $true }
    }
    try {
        Add-Type -AssemblyName System.IO.Compression.FileSystem
        [System.IO.Compression.ZipFile]::ExtractToDirectory($zip, $target)
        return $true
    } catch {
        Say ('解压失败：' + $_.Exception.Message) 'Red'
        return $false
    }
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
    # 整轮检查最多 25 秒：家里网络抖动时不要卡着玩家开游戏
    $deadline = (Get-Date).AddSeconds(25)
    # GitHub 的 Release 下载链接会被 CDN / 镜像缓存几分钟，加时间戳强制取最新清单。
    $fetchUrl = $ManifestUrl + $(if ($ManifestUrl -match '\?') { '&' } else { '?' }) + 't=' + $stamp
    # 只用 curl：OSS 给 25 秒 / 连接 15 秒 / 3 次（首次握手可能慢），GitHub 直连/镜像每个 10 秒 2 次。
    # 全部失败整轮再来一次（网络抖动很常见），仍失败才报错。
    for ($round = 1; $round -le 2 -and -not $manifest; $round++) {
        if ((Get-Date) -gt $deadline) { break }
        foreach ($pfx in (Get-MirrorOrder 'OSS')) {
            if ((Get-Date) -gt $deadline) { break }
            $tries = $(if ($pfx -eq 'OSS') { 2 } else { 1 })
            $tmo = $(if ($pfx -eq 'OSS') { 10 } else { 6 })
            $cto = $(if ($pfx -eq 'OSS') { 6 } else { 5 })
            for ($attempt = 0; $attempt -lt $tries; $attempt++) {
                if ((Get-Date) -gt $deadline) { break }
                $srcUrl = Get-SourceUrl $pfx $ManifestUrl
                $u = $srcUrl + $(if ($ManifestUrl -match '\?') { '&' } else { '?' }) + 't=' + ([DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()) + '-' + $round + '-' + $attempt
                $txt = Get-TextViaCurl $u $tmo $cto
                if (-not $txt) { $txt = Get-TextViaOther $u }   # curl 失败再换 WinHTTP 栈试一次
                if (-not $txt -and $pfx -eq 'OSS') { $txt = Get-TextViaCurl $u $tmo $cto -ForceV4 }   # 再强制 IPv4 试一次（IPv6 路由坏时有用）
                # DNS 抖动兜底：直接用已知 IP + --resolve，不经过系统 DNS 解析
                if (-not $txt -and $pfx -eq 'OSS') {
                    foreach ($ip in $OssFallbackIps) {
                        $txt = Get-TextViaCurl $u $tmo $cto -Resolve ($OssHost + ':443:' + $ip)
                        if ($txt) { Mark-BadMirror ''; break }
                    }
                }
                $obj = ConvertTo-Manifest $txt
                if ($obj -and $obj.build) {
                    $manifest = $obj
                    $usedMirror = $pfx
                    break
                }
                if ($txt -and $script:mkLogPath) {
                    $snip = $txt
                    if ($snip.Length -gt 80) { $snip = $snip.Substring(0, 80) }
                    Append-Shared $script:mkLogPath ('[' + (Get-Date -Format 'HH:mm:ss') + '] 清单内容异常（能下载但不是合法 JSON）：' + $(if ($pfx) { $pfx } else { 'GitHub 直连' }) + ' 长度=' + $txt.Length + ' 片段=' + ($snip -replace '\s+', ' '))
                }
                Start-Sleep -Milliseconds 400
            }
            if ($manifest) { break }
            if ($script:mkLogPath) {
                $pfxLabel = $(if ($pfx) { $pfx } else { 'GitHub 直连' })
                Append-Shared $script:mkLogPath ('[' + (Get-Date -Format 'HH:mm:ss') + '] 清单源失败：' + $pfxLabel + '（第 ' + $round + ' 轮，curl exit=' + $script:mkLastCurlCode + '）')
            }
        }
        if (-not $manifest -and $round -lt 2) { Start-Sleep -Seconds 5 }
    }
    if (-not $manifest) { foreach ($pfx in (Get-MirrorOrder 'OSS')) { Mark-BadMirror $pfx } }
    if ($manifest) {
        if ($usedMirror -eq 'OSS') { $srcLabel = '阿里云 OSS' }
        elseif ($usedMirror) { $srcLabel = '镜像 ' + $usedMirror }
        else { $srcLabel = 'GitHub 直连' }
        Say ("（已通过 " + $srcLabel + " 取到清单）") 'DarkGray'
    }
} elseif (Test-Path $ManifestUrl) {
    $manifest = ConvertTo-Manifest ([System.IO.File]::ReadAllText($ManifestUrl, [System.Text.Encoding]::UTF8))
}

if (-not $manifest) {
    # 已经是最新（或 15 分钟内刚确认过最新）时，网络抖一下不该吓人，也不该卡着开游戏
    $lastSeen = Join-Path $Root 'update-last-seen.txt'
    $seenBuild = ''
    $seenAge = 999
    if (Test-Path $lastSeen) {
        try {
            $seenBuild = ((Get-Content $lastSeen -Raw) -split "`r?`n")[0].Trim()
            $seenAge = ((Get-Date) - (Get-Item $lastSeen).LastWriteTime).TotalMinutes
        } catch { }
    }
    if ($localBuild -and ($localBuild -eq $seenBuild) -and $seenAge -lt 15) {
        Say '（网络暂时不通，15 分钟内已确认是最新版本，本次跳过更新检查）' 'DarkGray'
    } else {
        Say '【提示】现在连不上更新服务器（OSS / GitHub / 镜像都不通），本次跳过更新。' 'DarkGray'
        Say '        原因多半是本机网络抖动、开着代理/VPN 或 Tailscale 未登录；游戏可以正常玩。' 'DarkGray'
        Say '        想排查：双击「检查网络.bat」，会生成 net-log.txt。' 'DarkGray'
    }
    if ($script:mkLogPath) {
        Append-Shared $script:mkLogPath ('[' + (Get-Date -Format 'HH:mm:ss') + '] 更新检查跳过（网络不通），本机版本=' + $localBuild + ' lastSeen=' + $seenBuild + ' 距上次确认=' + [int]$seenAge + ' 分钟')
    }
    exit 0
}
# 成功拿到清单：记下 build 与时间，供下次网络抖动时判断「已是最新」
try {
    [System.IO.File]::WriteAllText((Join-Path $Root 'update-last-seen.txt'), [string]$manifest.build, (New-Object System.Text.UTF8Encoding($false)))
} catch { }

$notes = ''
if ($manifest.notes) { $notes = [string]$manifest.notes }

# ---------- 需要补丁吗 ----------
$needPatch = ($Force -or ($localBuild -ne $manifest.build))
$patchBytes = 0
if ($manifest.patch_bytes) { $patchBytes = [double]$manifest.patch_bytes }
$fileCount = 0
if ($manifest.files) { $fileCount = @($manifest.files).Count }

# ---------- 需要额外内容包（模组包）吗 ----------
$modTasks = New-Object System.Collections.ArrayList
$mpRoot = Join-Path $Root 'game\.minecraft\modpacks'
foreach ($mp in @($manifest.modpacks)) {
    if (-not $mp) { continue }
    if (-not $mp.id -or -not $mp.file) { continue }
    $marker = Join-Path $mpRoot ([string]$mp.id + '.json')
    $haveVer = ''
    if (Test-Path $marker) {
        try {
            $m = ConvertTo-Manifest ([System.IO.File]::ReadAllText($marker, [System.Text.Encoding]::UTF8))
            if ($m -and $m.version) { $haveVer = [string]$m.version }
        } catch { }
    }
    if ($haveVer -ne [string]$mp.version) { [void]$modTasks.Add($mp) }
}

if ((-not $needPatch) -and ($modTasks.Count -eq 0)) {
    Say ("已是最新版本（" + $manifest.build + "）") 'Green'
    exit 0
}

# ---------- 展示 ----------
Write-Host ''
Write-Host '---------------------------------------------' -ForegroundColor DarkCyan
function Remove-Obsolete($mf) {
    if (-not $mf -or -not $mf.deleted) { return 0 }
    $n = 0
    foreach ($rel in @($mf.deleted)) {
        if (-not $rel) { continue }
        $target = Join-Path $Root ([string]$rel).Replace('/', '\')
        $hits = @()
        if ($target -match '[*?]') {
            $hits = @(Get-ChildItem -Path $target -Force -ErrorAction SilentlyContinue)
        } elseif (Test-Path -LiteralPath $target) {
            $hits = @(Get-Item -LiteralPath $target -Force -ErrorAction SilentlyContinue)
        }
        foreach ($h in $hits) {
            try {
                Remove-Item -LiteralPath $h.FullName -Force -Recurse -ErrorAction Stop
                $n++
                Say ("   已清理旧文件: " + [string]$rel) 'Gray'
            } catch {
                Say ("   清理失败: " + $h.FullName) 'DarkYellow'
            }
        }
    }
    return $n
}

if ($needPatch) {
    Write-Host ("发现新版本：" + $manifest.build) -ForegroundColor Cyan
    if ($localBuild) { Write-Host ("当前版本：" + $localBuild) }
    if ($notes) { Write-Host ("更新内容：" + $notes) }
    Write-Host ("更新包大小：" + (Format-MB $patchBytes) + "，共 " + $fileCount + " 个文件")
}
$mpBytes = 0
foreach ($mp in $modTasks) {
    if ($mp.bytes) { $mpBytes += [double]$mp.bytes }
    $label = $(if ($mp.title) { [string]$mp.title } else { [string]$mp.id })
    Write-Host ("需要额外内容：" + $label + "（" + (Format-MB ([double]$mp.bytes)) + "）") -ForegroundColor Yellow
    if ($mp.notes) { Write-Host ("            " + [string]$mp.notes) -ForegroundColor DarkYellow }
}
if ($mpBytes -gt 0) {
    Write-Host ("本次总下载：" + (Format-MB ($patchBytes + $mpBytes)) + "（大文件下载期间请勿关闭窗口）") -ForegroundColor Yellow
}
Write-Host '---------------------------------------------' -ForegroundColor DarkCyan
Write-Host ''

if ($NoPrompt) {
    Say '（检测模式：只提示，不自动更新）' 'Yellow'
    Say '想更新就双击文件夹里的「检查更新.bat」。' 'Yellow'
    exit 0
}

$answer = Read-Host '现在更新吗？(Y/n)'
if ($answer -and $answer.Trim() -notmatch '^(y|Y|yes|YES|)$') {
    Say '已跳过更新。' 'Yellow'
    exit 0
}

# ---------- 1) 补丁 ----------
if ($needPatch) {
    if ($manifest.patch) {
        if ($ManifestUrl -match '^https?://') {
            $patchUrl = ($ManifestUrl -replace '/[^/]+$', '') + '/' + $manifest.patch
        } else {
            $patchUrl = Join-Path (Split-Path -Parent $ManifestUrl) $manifest.patch
        }
        $tmpZip = Join-Path $env:TEMP ('mc-anime-patch-' + $manifest.build + '.zip')
        Say ("下载补丁：" + $manifest.patch)
        if (Download-File $patchUrl $tmpZip $usedMirror) {
            $shaOk = $true
            if ($manifest.patch_sha256) {
                $want = ([string]$manifest.patch_sha256).ToUpperInvariant()
                $got = Get-Sha256 $tmpZip
                if ($want -ne $got) {
                    Say ("校验失败：期望 " + $want.Substring(0, 12) + "… 实际 " + $got.Substring(0, 12) + "…，已放弃更新。") 'Red'
                    Remove-Item $tmpZip -Force -ErrorAction SilentlyContinue
                    $shaOk = $false
                } else {
                    Say '文件校验通过' 'Green'
                }
            }
            if ($shaOk -and (Test-ExtractZip $tmpZip $Root)) {
                Say '补丁已覆盖' 'Green'
                # 删除清单里标记要删的文件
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
                [System.IO.File]::WriteAllText((Join-Path $Root 'update-build.txt'), [string]$manifest.build, (New-Object System.Text.UTF8Encoding($false)))
                $logLine = (Get-Date).ToString('yyyy-MM-dd HH:mm:ss') + "  " + $localBuild + " -> " + $manifest.build + "  files=" + $fileCount + "  " + $notes
                Append-Shared (Join-Path $Root 'update-log.txt') $logLine
            }
            Remove-Item $tmpZip -Force -ErrorAction SilentlyContinue
        } else {
            Say '补丁下载失败（GitHub 直连和镜像都不通），可稍后重试。' 'Red'
        }
    }
}

# ---------- 1.5) 清理废弃文件（manifest.deleted，支持 * 通配符）----------
$removedObsolete = Remove-Obsolete $manifest
if ($removedObsolete -gt 0) { Say ("已删除废弃文件 " + $removedObsolete + " 个（旧版残留 mod 等）") 'Gray' }

# ---------- 2) 额外内容包（模组包） ----------
foreach ($mp in $modTasks) {
    $mpName = [string]$mp.file
    if ($ManifestUrl -match '^https?://') {
        $mpUrl = ($ManifestUrl -replace '/[^/]+$', '') + '/' + $mpName
    } else {
        $mpUrl = Join-Path (Split-Path -Parent $ManifestUrl) $mpName
    }
    $label = $(if ($mp.title) { [string]$mp.title } else { [string]$mp.id })
    Say ("下载 " + $label + "：" + $mpName + "（" + (Format-MB ([double]$mp.bytes)) + "，可能需要几分钟）") 'Cyan'
    $mpZip = Join-Path $env:TEMP ('mc-anime-mp-' + [string]$mp.id + '-' + [string]$mp.version + '.zip')
    $sw = [Diagnostics.Stopwatch]::StartNew()
    if (-not (Download-Big $mpUrl $mpZip $usedMirror)) {
        Say ('下载失败：' + $label + '，跳过（可稍后重试或让朋友直接发这个包）') 'Red'
        Remove-Item $mpZip -Force -ErrorAction SilentlyContinue
        continue
    }
    $sw.Stop()
    Say ("  下载完成 " + (Format-MB (Get-Item $mpZip).Length) + "，用时 " + [math]::Round($sw.Elapsed.TotalSeconds) + " 秒") 'DarkGray'
    if ($mp.sha256) {
        $want = ([string]$mp.sha256).ToUpperInvariant()
        $got = Get-Sha256 $mpZip
        if ($want -ne $got) {
            Say ("  校验失败：期望 " + $want.Substring(0, 12) + "… 实际 " + $got.Substring(0, 12) + "…，跳过") 'Red'
            Remove-Item $mpZip -Force -ErrorAction SilentlyContinue
            continue
        }
        Say '  校验通过' 'Green'
    }
    if (-not (Test-ExtractZip $mpZip $Root)) {
        Remove-Item $mpZip -Force -ErrorAction SilentlyContinue
        continue
    }
    if (-not (Test-Path $mpRoot)) { New-Item -ItemType Directory -Path $mpRoot -Force | Out-Null }
    $markerObj = [ordered]@{ id = [string]$mp.id; version = [string]$mp.version; at = (Get-Date).ToString('yyyy-MM-dd HH:mm:ss') }
    [System.IO.File]::WriteAllText((Join-Path $mpRoot ([string]$mp.id + '.json')), ($markerObj | ConvertTo-Json -Depth 3), (New-Object System.Text.UTF8Encoding($false)))
    Append-Shared (Join-Path $Root 'update-log.txt') ((Get-Date).ToString('yyyy-MM-dd HH:mm:ss') + "  modpack " + $mp.id + " -> " + $mp.version + "  " + $mpName)
    Say ('  ' + $label + ' 已安装') 'Green'
    Remove-Item $mpZip -Force -ErrorAction SilentlyContinue
}

Write-Host ''
if ($needPatch) { Write-Host ("版本：" + $manifest.build) -ForegroundColor Green }
if ($modTasks.Count -gt 0) { Write-Host ("额外内容：已检查 " + $modTasks.Count + " 项") -ForegroundColor Green }
Write-Host '游戏即将启动（首次拿到新模组会慢 20~40 秒）。' -ForegroundColor Gray
Write-Host ''
exit 0

