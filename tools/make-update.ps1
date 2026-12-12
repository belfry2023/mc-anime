# ============================================================
#  make-update.ps1 —— 房主侧：把「上次发布之后的改动」打成增量更新包
#  用法：
#    powershell -NoProfile -ExecutionPolicy Bypass -File tools\make-update.ps1 -Upload
#    ... -Base <commit>      指定基线（默认读 tools\update-base.txt）
#    ... -Notes "说明文字"    写进更新清单，朋友那边会看到
#    ... -DryRun             只生成，不上传
#  产物：dist\update\mc-anime-patch-<版本>.zip  +  dist\update\mc-anime-update.json
#  上传：替换 Release 里的 mc-anime-update.json / mc-anime-patch-*.zip（旧补丁保留）
# ============================================================
param(
    [string]$Base = '',
    [string]$Notes = '',
    [switch]$Upload,
    [switch]$DryRun,
    [string]$Tag = 'v1.0.0',
    [string]$Repo = 'belfry2023/mc-anime',
    [string]$ExtraDelete = ''
)

$ErrorActionPreference = 'Stop'
$here = $PSScriptRoot
$root = Split-Path -Parent $here
Set-Location $root

Write-Host '=== mc-anime 增量更新打包 ===' -ForegroundColor Cyan

if (-not $Base) {
    # 优先读固定锚点 update-anchor.txt：所有补丁都从「上一个整包」开始算，
    # 这样不管玩家落后多少个版本，一次更新就能补齐（不需要连续按很多次 y）。
    $anchorFile = Join-Path $here 'update-anchor.txt'
    $baseFile = Join-Path $here 'update-base.txt'
    if (Test-Path $anchorFile) {
        $Base = (Get-Content $anchorFile -Raw).Trim()
        Write-Host ("基线（固定锚点 tools\update-anchor.txt，累积补丁）：" + $Base)
    } elseif (Test-Path $baseFile) {
        $Base = (Get-Content $baseFile -Raw).Trim()
        Write-Host ("基线（来自 tools\update-base.txt）：" + $Base)
    } else {
        throw '缺少基线：请用 -Base <commit> 指定上一次发布时的提交'
    }
} else {
    Write-Host ("基线（命令行指定）：" + $Base)
}

$baseSha = (& git rev-parse $Base).Trim()
$headSha = (& git rev-parse HEAD).Trim()
$build = Get-Date -Format 'yyyyMMdd.HHmmss'
Write-Host ("HEAD = " + $headSha.Substring(0, 7) + "   版本号 = " + $build)

# 只收客户端/服务端真正会用到的东西，避免把 tools、docs、tmp 打进补丁
$allowed = @(
    '^game/\.minecraft/kubejs/',
    '^game/\.minecraft/config/',
    '^game/\.minecraft/defaultconfigs/',
    '^game/\.minecraft/patchouli_books/',
    '^game/\.minecraft/tacz/',
    '^game/\.minecraft/sexmod',
    '^game/\.minecraft/millenaire',
    '^launch-game\.ps1$',
    '^check-update\.ps1$',
    '^net-diag\.ps1$',
    '^tools/统一键位\.ps1$',
    '^tools/低配优化\.ps1$',
    '^[^/]+\.bat$',
    '^README\.md$',
    '^game/\.minecraft/modlist\.json$',
    '^MODS\.md$',
    '^[^/]+\.md$'
)

$lines = & git diff --name-status $baseSha $headSha
$changed = New-Object System.Collections.Generic.List[string]
$deleted = New-Object System.Collections.Generic.List[string]

foreach ($line in $lines) {
    if (-not $line) { continue }
    $parts = $line -split "`t"
    if ($parts.Count -lt 2) { continue }
    $op = $parts[0]
    $path = $parts[$parts.Count - 1]
    $path = $path -replace '\\', '/'
    $ok = $false
    foreach ($rx in $allowed) {
        if ($path -match $rx) { $ok = $true; break }
    }
    if (-not $ok) { continue }
    if ($op.StartsWith('D')) {
        $deleted.Add($path)
    } elseif ($op.StartsWith('R')) {
        # 重命名：旧名删掉、新名收进来
        $oldPath = $parts[1] -replace '\\', '/'
        $deleted.Add($oldPath)
        $changed.Add($path)
    } else {
        $changed.Add($path)
    }
}

$changed = $changed | Select-Object -Unique
$deleted = $deleted | Select-Object -Unique

# 用 List 重建（-File 传参时 $deleted 可能退化成字符串，直接 .Add 会报 null）
$delList = New-Object System.Collections.Generic.List[string]
foreach ($d in @($deleted)) { if ($d) { $delList.Add([string]$d) } }
foreach ($extra in ($ExtraDelete -split '[;,]')) {
    $e = ($extra -replace '\\', '/').Trim()
    if ($e -and -not $delList.Contains($e)) { $delList.Add($e) }
}
$deleted = $delList

Write-Host ("改动文件 " + @($changed).Count + " 个，删除 " + @($deleted).Count + " 个")
foreach ($p in $changed) { Write-Host ("  + " + $p) -ForegroundColor Green }
foreach ($p in $deleted) { Write-Host ("  - " + $p) -ForegroundColor DarkYellow }

if (@($changed).Count -eq 0 -and @($deleted).Count -eq 0) {
    Write-Host '没有需要发布的变化（基线 == HEAD）' -ForegroundColor Yellow
    return
}

$outDir = Join-Path $root 'dist\update'
New-Item -ItemType Directory -Force -Path $outDir | Out-Null
$zipName = 'mc-anime-patch-' + $build + '.zip'
$zipPath = Join-Path $outDir $zipName
if (Test-Path $zipPath) { Remove-Item $zipPath -Force }

Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem
$zip = [System.IO.Compression.ZipFile]::Open($zipPath, [System.IO.Compression.ZipArchiveMode]::Create)
$files = @()
try {
    foreach ($rel in $changed) {
        $abs = Join-Path $root ($rel -replace '/', '\')
        if (-not (Test-Path $abs)) {
            Write-Host ("跳过（本地不存在）：" + $rel) -ForegroundColor Yellow
            continue
        }
        $entryName = $rel
        [System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip, $abs, $entryName, [System.IO.Compression.CompressionLevel]::Optimal) | Out-Null
        $files += [pscustomobject]@{
            path   = $rel
            sha256 = (Get-FileHash $abs -Algorithm SHA256).Hash
            bytes  = (Get-Item $abs).Length
        }
    }
} finally {
    $zip.Dispose()
}

$patchBytes = (Get-Item $zipPath).Length
$patchSha = (Get-FileHash $zipPath -Algorithm SHA256).Hash
Write-Host ("补丁包：" + $zipName + "  " + [math]::Round($patchBytes / 1024, 1) + " KB") -ForegroundColor Cyan

$manifest = [ordered]@{
    build        = $build
    notes        = $Notes
    created      = (Get-Date).ToString('yyyy-MM-dd HH:mm:ss')
    cumulative   = $true          # 补丁从固定锚点算起，落后多少版都能一次补齐
    anchor       = $baseSha
    base         = $baseSha
    head         = $headSha
    patch        = $zipName
    patch_bytes  = $patchBytes
    patch_sha256 = $patchSha
    files        = $files
    deleted      = @($deleted)
}
# 保留上一次清单里的「内容包（modpacks）」条目，否则每次发补丁都会把模组包登记洗掉
$manifestPath = Join-Path $outDir 'mc-anime-update.json'
if (Test-Path $manifestPath) {
    try {
        $prev = [System.IO.File]::ReadAllText($manifestPath, [System.Text.Encoding]::UTF8) | ConvertFrom-Json
        if ($prev.modpacks -and @($prev.modpacks).Count -gt 0) {
            $manifest['modpacks'] = @($prev.modpacks)
            Write-Host ('继承已有内容包登记：' + (@($prev.modpacks).Count) + ' 项')
        }
    } catch { }
}
$json = $manifest | ConvertTo-Json -Depth 8
[System.IO.File]::WriteAllText($manifestPath, $json, (New-Object System.Text.UTF8Encoding($false)))

# 自检：清单必须是合法 JSON，且不含非法字符（曾因中文乱码/半个字符导致客户端 ConvertFrom-Json 报「传入的对象无效」）
function Test-ManifestOk([string]$path) {
    try {
        $raw = [System.IO.File]::ReadAllText($path, [System.Text.Encoding]::UTF8)
        if ($raw.IndexOf([char]0xFFFD) -ge 0) { return $false }
        $null = $raw | ConvertFrom-Json
        return $true
    } catch { return $false }
}
if (-not (Test-ManifestOk $manifestPath)) {
    Write-Host '警告：生成的清单不是合法 JSON（多因中文乱码），自动改用 ASCII 说明重写…' -ForegroundColor Yellow
    $manifest['notes'] = 'update (notes auto-sanitized)'
    if ($manifest['modpacks']) {
        foreach ($mp in @($manifest['modpacks'])) { $mp['title'] = [string]$mp['id']; $mp['notes'] = "$($mp['id']) modpack" }
    }
    $json = $manifest | ConvertTo-Json -Depth 8
    [System.IO.File]::WriteAllText($manifestPath, $json, (New-Object System.Text.UTF8Encoding($false)))
    if (-not (Test-ManifestOk $manifestPath)) { throw '清单自检失败：写入后仍不是合法 JSON，已中止发布。' }
    Write-Host '已用 ASCII 说明重写清单并通过自检。' -ForegroundColor Yellow
}
Write-Host ("清单：" + $manifestPath)

if ($DryRun -or -not $Upload) {
    Write-Host '未上传（加 -Upload 才会传到 GitHub Release）' -ForegroundColor Yellow
    Write-Host ("记得发布后把基线写成：" + $headSha)
    return
}

# ---------- 上传 ----------
$cred = ("protocol=https`nhost=github.com`n`n" | & git credential fill)
$token = ($cred | Select-String '^password=').Line -replace '^password=', ''
if (-not $token) { throw '拿不到 GitHub token（git credential fill 失败）' }

$relApi = "https://api.github.com/repos/$Repo/releases/tags/$Tag"
$headers = @{ Authorization = "token $token"; 'User-Agent' = 'mc-anime-update' }
$rel = Invoke-RestMethod -Uri $relApi -Headers $headers -TimeoutSec 40

function Get-Release {
    return Invoke-RestMethod -Uri $relApi -Headers $headers -TimeoutSec 40
}

function Remove-Asset([string]$name) {
    $fresh = Get-Release
    $hit = $fresh.assets | Where-Object { $_.name -eq $name }
    foreach ($a in @($hit)) {
        if ($a) {
            Invoke-RestMethod -Method Delete -Uri ("https://api.github.com/repos/$Repo/releases/assets/" + $a.id) -Headers $headers -TimeoutSec 40 | Out-Null
            Write-Host ("已删除旧资产：" + $a.name) -ForegroundColor DarkYellow
        }
    }
}

function Upload-Asset([string]$path, [string]$name, [string]$type) {
    $url = "https://uploads.github.com/repos/$Repo/releases/" + $rel.id + "/assets?name=" + [uri]::EscapeDataString($name)
    $code = & curl.exe -sS -o NUL -w "%{http_code}" -X POST -H ("Authorization: token " + $token) -H ("Content-Type: " + $type) --data-binary "@$path" $url
    $code = ($code | Out-String).Trim()
    if ($code -notmatch '^2\d\d$') {
        throw ("上传失败：" + $name + "  HTTP " + $code + "（同名资产可能已存在）")
    }
    Write-Host ("已上传：" + $name + "  HTTP " + $code) -ForegroundColor Green
}

# 清单固定名字（客户端只认它），补丁按版本名保留；
# 同名补丁（同一分钟重复发布）要先删掉，否则 GitHub 会 422 而 curl 不会报错。
Remove-Asset 'mc-anime-update.json'
Remove-Asset $zipName
Upload-Asset $zipPath $zipName 'application/zip'
Upload-Asset $manifestPath 'mc-anime-update.json' 'application/json'

# 上传后核对，避免「清单与补丁对不上 → 校验失败，已放弃更新」
$check = Get-Release
$remoteZip = $check.assets | Where-Object { $_.name -eq $zipName } | Select-Object -First 1
$remoteJson = $check.assets | Where-Object { $_.name -eq 'mc-anime-update.json' } | Select-Object -First 1
if (-not $remoteZip) { throw '核对失败：Release 上没有补丁资产' }
if (-not $remoteJson) { throw '核对失败：Release 上没有清单资产' }
if ([int64]$remoteZip.size -ne [int64]$patchBytes) {
    throw ("核对失败：补丁大小不一致（远端 " + $remoteZip.size + " / 本地 " + $patchBytes + "）")
}
if ([int64]$remoteJson.size -ne [int64](Get-Item $manifestPath).Length) {
    throw ("核对失败：清单大小不一致（远端 " + $remoteJson.size + " / 本地 " + (Get-Item $manifestPath).Length + "）")
}
Write-Host ("上传核对通过：补丁 " + $remoteZip.size + " 字节 / 清单 " + $remoteJson.size + " 字节") -ForegroundColor Cyan

# 写回基线，下一次只算增量
[System.IO.File]::WriteAllText((Join-Path $here 'update-base.txt'), $headSha, (New-Object System.Text.UTF8Encoding($false)))

Write-Host ''
Write-Host ("发布完成。朋友下次启动游戏会看到更新提示：版本 " + $build) -ForegroundColor Cyan
Write-Host ("更新说明：" + $Notes)
