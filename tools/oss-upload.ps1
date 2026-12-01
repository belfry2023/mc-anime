param(
    [Parameter(Mandatory = $true)][string]$AccessKeyId,
    [Parameter(Mandatory = $true)][string]$AccessKeySecret,
    [Parameter(Mandatory = $true)][string]$Bucket,
    [string]$Endpoint = 'oss-cn-hangzhou.aliyuncs.com',
    [switch]$SkipClient,          # 跳过 1.85GB 整包
    [switch]$OnlyAssets,          # 只传清单/补丁/载具包
    [switch]$SkipModpacks,        # 跳过内容包（模组包没变时可省 90 秒）
    [switch]$DryRun
)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root
$curl = Join-Path $env:SystemRoot 'System32\curl.exe'

function Get-OssAuth([string]$method, [string]$key, [string]$date, [string]$ctype = 'application/octet-stream') {
    $stringToSign = $method + "`n`n" + $ctype + "`n" + $date + "`n/" + $Bucket + "/" + $key
    $hmac = New-Object System.Security.Cryptography.HMACSHA1
    $hmac.Key = [Text.Encoding]::UTF8.GetBytes($AccessKeySecret)
    $sig = [Convert]::ToBase64String($hmac.ComputeHash([Text.Encoding]::UTF8.GetBytes($stringToSign)))
    return 'OSS ' + $AccessKeyId + ':' + $sig
}

function Put-Object([string]$file, [string]$key) {
    if (-not (Test-Path $file)) { Write-Host ('  跳过（不存在）：' + $file) -ForegroundColor DarkYellow; return }
    $len = (Get-Item $file).Length
    $mb = [math]::Round($len / 1MB, 2)
    $url = 'https://' + $Bucket + '.' + $Endpoint + '/' + $key
    if ($DryRun) { Write-Host ('  [dry] ' + $key + '  ' + $mb + ' MB -> ' + $url) -ForegroundColor DarkGray; return }
    Write-Host ('  上传 ' + $key + '（' + $mb + ' MB）…') -ForegroundColor Cyan
    $date = [DateTime]::UtcNow.ToString('r')
    $auth = Get-OssAuth 'PUT' $key $date
    $sw = [Diagnostics.Stopwatch]::StartNew()
    $out = & $curl -sS --max-time 3600 -X PUT `
        -H ('Date: ' + $date) `
        -H 'Content-Type: application/octet-stream' `
        -H ('Authorization: ' + $auth) `
        --upload-file $file `
        -w '%{http_code}' $url 2>&1
    $sw.Stop()
    $code = ($out | Select-Object -Last 1)
    if ($code -eq '200') {
        Write-Host ('  ✓ ' + $key + '  ' + $mb + ' MB  ' + [int]$sw.Elapsed.TotalSeconds + 's') -ForegroundColor Green
    } else {
        Write-Host ('  ✗ ' + $key + ' HTTP ' + $code + '  ' + (($out | Select-Object -SkipLast 1) -join ' ')) -ForegroundColor Red
    }
}

Write-Host '=== 上传到阿里云 OSS ===' -ForegroundColor Cyan
Write-Host ('  bucket = ' + $Bucket + '   endpoint = ' + $Endpoint)

$mfPath = Join-Path $root 'dist\update\mc-anime-update.json'
if (-not (Test-Path $mfPath)) { throw ('找不到清单：' + $mfPath) }
$mf = Get-Content $mfPath -Raw -Encoding UTF8 | ConvertFrom-Json

# 1) 清单
Put-Object $mfPath 'mc-anime-update.json'
# 2) 清单里登记的补丁
Put-Object (Join-Path $root ('dist\update\' + $mf.patch)) $mf.patch
# 3) 清单里登记的内容包（可能在 dist\update\ 或 dist\modpacks\）
if (-not $SkipModpacks) {
foreach ($mp in @($mf.modpacks)) {
    if ($mp -and $mp.file) {
        $p1 = Join-Path $root ('dist\update\' + $mp.file)
        $p2 = Join-Path $root ('dist\modpacks\' + $mp.file)
        if (Test-Path $p1) { Put-Object $p1 $mp.file } elseif (Test-Path $p2) { Put-Object $p2 $mp.file } else { Write-Host ('  找不到内容包：' + $mp.file) -ForegroundColor Red }
    }
}
}
# 4) 引导脚本（老朋友自救用）
foreach ($n in @('一键修复更新.ps1', '一键修复更新.bat', '装载具包.ps1', '装载具包.bat')) {
    Put-Object (Join-Path $root ('dist\给朋友\' + $n)) $n
}
# 4b) 联网诊断（根目录，随补丁一起发）
foreach ($n in @('net-diag.ps1', '检查网络.bat')) {
    $p = Join-Path $root $n
    if (Test-Path $p) { Put-Object $p $n } else { Write-Host ('  缺少诊断文件：' + $n) -ForegroundColor Yellow }
}
# 5) 整包
if (-not $SkipClient -and -not $OnlyAssets) { Put-Object 'dist\release\mc-anime-client.zip' 'mc-anime-client.zip' }

Write-Host ''
Write-Host '=== 公开访问校验（只对「公共读」bucket 有效）===' -ForegroundColor Cyan
foreach ($k in @('mc-anime-update.json', 'mc-anime-client.zip')) {
    $u = 'https://' + $Bucket + '.' + $Endpoint + '/' + $k
    $sinkTmp = Join-Path $env:TEMP ('oss_chk_' + [guid]::NewGuid().ToString('N') + '.txt')
    $r = & $curl -sS -I -m 25 -o $sinkTmp -w '%{http_code}' $u 2>&1
    Remove-Item $sinkTmp -ErrorAction SilentlyContinue
    Write-Host ('  ' + $k.PadRight(32) + ' ' + $r)
}
Write-Host 'DONE' -ForegroundColor Green
