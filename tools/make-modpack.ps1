# ============================================================
#  make-modpack.ps1 —— 房主侧：把「大文件内容包」（模组包等）打成 zip、
#  上传到 Release，并把登记信息合并进 mc-anime-update.json 的 modpacks 数组。
#
#  客户端 check-update.ps1 会读 manifest.modpacks，按 id+version 判断是否已装，
#  未装就自动下载 → 校验 sha256 → 解压到安装根 → 写标记文件
#  game\.minecraft\modpacks\<id>.json
#
#  用法示例（把载具三件套 + 配置做成一个内容包）：
#    powershell -NoProfile -ExecutionPolicy Bypass -File tools\make-modpack.ps1 `
#      -Id vehicles `
#      -Title '载具模组（卓越前线 + Frontline）' `
#      -Version 2.0.0 `
#      -Notes '新增坦克/战机/火炮约 90 台' `
#      -Files 'game/.minecraft/mods/superbwarfare-0.8.9.2-mc1.20.1-all.jar',
#             'game/.minecraft/mods/kotlinforforge-4.12.0-all.jar',
#             'game/.minecraft/mods/fcp-2.0.0.jar' `
#      -Upload
# ============================================================
param(
    [Parameter(Mandatory = $true)][string]$Id,
    [Parameter(Mandatory = $true)][string[]]$Files,
    [string]$Version = '',
    [string]$Title = '',
    [string]$Notes = '',
    [string]$Tag = 'v1.0.0',
    [string]$Repo = 'belfry2023/mc-anime',
    [string]$OutDir = 'dist\modpacks',
    [switch]$Upload
)

$ErrorActionPreference = 'Stop'

# powershell.exe -File 传数组时会拼成一个字符串，这里兼容「逗号分隔的单串」写法
if ($Files.Count -eq 1 -and $Files[0] -match ',') { $Files = $Files[0] -split ',' }
$Files = @($Files | ForEach-Object { ([string]$_).Trim() } | Where-Object { $_ })

$root = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
if (-not $Version) { $Version = Get-Date -Format 'yyyyMMdd.HHmmss' }
if (-not $Title) { $Title = $Id }

function Write-Step([string]$t) { Write-Host ('[modpack] ' + $t) -ForegroundColor Cyan }
function Get-CurlPath {
    $c = Join-Path $env:SystemRoot 'System32\curl.exe'
    if (Test-Path $c) { return $c }
    return 'curl.exe'
}
function Get-Token {
    $out = "protocol=https`nhost=github.com`npath=$Repo.git`n" | git credential fill 2>$null
    $line = @($out | Where-Object { $_ -match '^password=' }) | Select-Object -First 1
    if (-not $line) { throw '未取到 GitHub token（git credential fill 失败）' }
    return ($line -replace '^password=', '')
}

# ---------- 校验文件 ----------
$rel = New-Object System.Collections.ArrayList
foreach ($f in $Files) {
    $norm = ($f -replace '\\', '/')
    $abs = Join-Path $root ($norm -replace '/', '\')
    if (-not (Test-Path $abs)) { throw ('文件不存在：' + $norm) }
    [void]$rel.Add($norm)
}
Write-Step ('打包 ' + $rel.Count + ' 个文件，版本 ' + $Version)

# ---------- 打 zip（条目名保持相对安装根目录的路径） ----------
$outFull = Join-Path $root $OutDir
if (-not (Test-Path $outFull)) { New-Item -ItemType Directory -Path $outFull -Force | Out-Null }
$zipName = 'mc-anime-modpack-' + $Id + '-' + $Version + '.zip'
$zipPath = Join-Path $outFull $zipName
if (Test-Path $zipPath) { Remove-Item $zipPath -Force }

$tar = Join-Path $env:SystemRoot 'System32\tar.exe'
$argList = @('-a', '-c', '-f', $zipPath, '-C', $root) + $rel.ToArray()
& $tar @argList
if ($LASTEXITCODE -ne 0) { throw 'tar 打包失败' }

$zi = Get-Item $zipPath
$sha = (Get-FileHash $zipPath -Algorithm SHA256).Hash.ToUpperInvariant()
Write-Step ('zip = ' + $zipName + '  ' + [math]::Round($zi.Length / 1MB, 1) + ' MB')
Write-Step ('sha256 = ' + $sha)

$entry = [ordered]@{
    id      = $Id
    title   = $Title
    version = $Version
    file    = $zipName
    sha256  = $sha
    bytes   = [int64]$zi.Length
    notes   = $Notes
    files   = @($rel.ToArray())
}

if (-not $Upload) {
    Write-Step '未指定 -Upload，跳过上传（只在本地生成 zip）'
    $entry | ConvertTo-Json -Depth 5
    exit 0
}

# ---------- 上传 ----------
$curl = Get-CurlPath
$tok = Get-Token
$hdr = @('-H', ('Authorization: token ' + $tok), '-H', 'User-Agent: mc-anime-modpack')

$relJson = & $curl -sS --max-time 60 @(@('-H', ('Authorization: token ' + $tok)), @('-H', 'User-Agent: mc-anime-modpack'), @(('https://api.github.com/repos/' + $Repo + '/releases/tags/' + $Tag)))
$relObj = $relJson | ConvertFrom-Json
if (-not $relObj.id) { throw ('找不到 Release ' + $Tag) }

function Get-Assets {
    for ($i = 0; $i -lt 6; $i++) {
        $json = & $curl -sS --max-time 60 @(@('-H', ('Authorization: token ' + $tok)), @('-H', 'User-Agent: mc-anime-modpack'), @(('https://api.github.com/repos/' + $Repo + '/releases/' + $relObj.id + '/assets?per_page=100')))
        $arr = @($json | ConvertFrom-Json)
        if ($arr.Count -gt 0) { return $arr }
        Start-Sleep -Seconds 2
    }
    return @()
}
function Remove-AssetByName([string]$name) {
    foreach ($a in (Get-Assets)) {
        if ($a.name -eq $name) {
            & $curl -sS --max-time 60 -o NUL @(@('-X', 'DELETE'), @('-H', ('Authorization: token ' + $tok)), @('-H', 'User-Agent: mc-anime-modpack'), @(('https://api.github.com/repos/' + $Repo + '/releases/assets/' + $a.id)))
            Write-Step ('  已删除同名旧资产 ' + $name)
            # 删除是异步的，等它真的从列表里消失，否则紧接着上传会 422
            for ($k = 0; $k -lt 30; $k++) {
                $still = @((Get-Assets) | Where-Object { $_.name -eq $name })
                if ($still.Count -eq 0) { break }
                Start-Sleep -Seconds 1
            }
        }
    }
}
function Upload-Asset([string]$path, [string]$name, [string]$ctype) {
    $want = [int64](Get-Item $path).Length
    foreach ($a in (Get-Assets)) {
        if ($a.name -eq $name -and [int64]$a.size -eq $want -and $a.state -eq 'uploaded') {
            Write-Step ('  复用已上传资产 ' + $name + '（' + $a.size + ' 字节）')
            return $a
        }
    }
    $code = ''
    for ($try = 1; $try -le 6; $try++) {
        $code = & $curl -sS --max-time 3600 -o NUL -w '%{http_code}' -X POST @($hdr) -H ('Content-Type: ' + $ctype) --data-binary ('@' + $path) ('https://uploads.github.com/repos/' + $Repo + '/releases/' + $relObj.id + '/assets?name=' + [uri]::EscapeDataString($name))
        if ($code -match '^2') { break }
        # 422 already_exists：说明与同名资产冲突（删除有延迟），先按名字硬删再重试
        if ($code -eq '422') {
            foreach ($a in (Get-Assets)) {
                if ($a.name -eq $name) {
                    & $curl -sS --max-time 60 -o NUL @(@('-X', 'DELETE'), @('-H', ('Authorization: token ' + $tok)), @('-H', 'User-Agent: mc-anime-modpack'), @(('https://api.github.com/repos/' + $Repo + '/releases/assets/' + $a.id)))
                }
            }
            Start-Sleep -Seconds 5
        } else {
            Start-Sleep -Seconds 3
        }
        Write-Step ('  上传返回 ' + $code + '，重试（' + $try + '/6）')
        foreach ($a in (Get-Assets)) {
            if ($a.name -eq $name -and [int64]$a.size -eq $want -and $a.state -eq 'uploaded') {
                Write-Step ('  复用已上传资产 ' + $name + '（' + $a.size + ' 字节）')
                return $a
            }
        }
    }
    if ($code -notmatch '^2') { throw ('上传失败 ' + $name + ' HTTP ' + $code) }
    Write-Step ('  已上传 ' + $name + ' (HTTP ' + $code + ')')
    for ($i = 0; $i -lt 10; $i++) {
        foreach ($a in (Get-Assets)) {
            if ($a.name -eq $name -and [int64]$a.size -eq $want) { return $a }
        }
        Start-Sleep -Seconds 2
    }
    return $null
}

Write-Step '上传内容包 zip…'
Remove-AssetByName $zipName
$up = Upload-Asset $zipPath $zipName 'application/zip'
if (-not $up) { throw '上传后找不到资产' }
if ([int64]$up.size -ne [int64]$zi.Length) { throw ('远端大小不一致：' + $up.size + ' vs ' + $zi.Length) }
Write-Step ('  远端大小一致：' + $up.size)

# ---------- 合并清单 ----------
Write-Step '更新清单 mc-anime-update.json…'
$manName = 'mc-anime-update.json'
$manLocal = Join-Path $root 'dist\update\mc-anime-update.json'
$manTxt = $null
if (Test-Path $manLocal) {
    $manTxt = [System.IO.File]::ReadAllText($manLocal, [System.Text.Encoding]::UTF8)
}
if (-not $manTxt) {
    $urls = @(('https://github.com/' + $Repo + '/releases/download/' + $Tag + '/' + $manName), ('https://gh-proxy.com/https://github.com/' + $Repo + '/releases/download/' + $Tag + '/' + $manName))
    foreach ($u in $urls) {
        $t = & $curl -sS -L --max-time 60 $u 2>$null
        if ($t -and $t -match '"build"') { $manTxt = [string]::Join("`n", @($t)); break }
    }
}
if (-not $manTxt) { throw '取不到现有清单（先跑 tools\make-update.ps1 生成一次）' }

$man = $manTxt | ConvertFrom-Json
$list = New-Object System.Collections.ArrayList
foreach ($m in @($man.modpacks)) {
    if (-not $m) { continue }
    if ([string]$m.id -eq $Id) { continue }
    [void]$list.Add($m)
}
[void]$list.Add([pscustomobject]$entry)

$order = [ordered]@{}
foreach ($p in $man.PSObject.Properties) { $order[$p.Name] = $p.Value }
if ($order.Contains('modpacks')) { $order['modpacks'] = @($list.ToArray()) } else { $order['modpacks'] = @($list.ToArray()) }

$jsonOut = $order | ConvertTo-Json -Depth 8
$manOut = Join-Path $root ('dist\update\' + $manName)
if (-not (Test-Path (Split-Path $manOut -Parent))) { New-Item -ItemType Directory -Path (Split-Path $manOut -Parent) -Force | Out-Null }
[System.IO.File]::WriteAllText($manOut, $jsonOut, (New-Object System.Text.UTF8Encoding($false)))
Write-Step ('本地清单已更新：' + $manOut)

Remove-AssetByName $manName
$upMan = Upload-Asset $manOut $manName 'application/json'
if (-not $upMan) { throw '清单上传后找不到资产' }
Write-Step ('清单已上传（' + $upMan.size + ' 字节）')

Write-Step '完成。客户端下次启动会看到新的内容包并提示下载。'
$entry | ConvertTo-Json -Depth 5
exit 0
