param(
    [Parameter(Mandatory = $true)][string]$AccountId,
    [Parameter(Mandatory = $true)][string]$AccessKey,
    [Parameter(Mandatory = $true)][string]$SecretKey,
    [string]$Bucket = 'mc-anime',
    [string]$PublicBase = '',      # 例如 https://pub-1234abcd.r2.dev
    [switch]$OnlyAssets,           # 只传发布资产，不传整包
    [switch]$SkipClient            # 跳过 1.85GB 整包
)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root
$curl = Join-Path $env:SystemRoot 'System32\curl.exe'
$host_ = 'https://' + $AccountId + '.r2.cloudflarestorage.com'
$sig = 'aws:amz:auto:s3'

function Put-Object([string]$file, [string]$key) {
    if (-not (Test-Path $file)) { Write-Host ('  跳过（不存在）：' + $file) -ForegroundColor DarkYellow; return $false }
    $size = [math]::Round((Get-Item $file).Length / 1MB, 2)
    $url = $host_ + '/' + $Bucket + '/' + $key
    Write-Host ('  上传 ' + $key + '（' + $size + ' MB）…') -ForegroundColor Cyan
    $sw = [Diagnostics.Stopwatch]::StartNew()
    $code = & $curl -sS -o $null -w '%{http_code}' -X PUT --max-time 3600 `
        --aws-sigv4 $sig --user ($AccessKey + ':' + $SecretKey) `
        -H 'Content-Type: application/octet-stream' --upload-file $file $url 2>&1
    $sw.Stop()
    if ($code -eq '200') {
        Write-Host ('  ✓ ' + $key + '  ' + $size + ' MB  ' + [int]$sw.Elapsed.TotalSeconds + 's') -ForegroundColor Green
        return $true
    }
    Write-Host ('  ✗ ' + $key + ' HTTP ' + $code) -ForegroundColor Red
    return $false
}

Write-Host '=== 上传到 Cloudflare R2 ===' -ForegroundColor Cyan
Write-Host ('  bucket = ' + $Bucket + '   endpoint = ' + $host_)

$files = @(
    @{ p = 'dist\update\mc-anime-update.json'; k = 'mc-anime-update.json' },
    @{ p = 'dist\release\mc-anime-patch-20261201.165150.zip'; k = 'mc-anime-patch-20261201.165150.zip' },
    @{ p = 'dist\update\mc-anime-modpack-vehicles-20261201.1.zip'; k = 'mc-anime-modpack-vehicles-20261201.1.zip' }
)
foreach ($f in $files) { Put-Object $f.p $f.k | Out-Null }

# 最新补丁：从清单里读，保证与线上版本一致
$mf = Join-Path $root 'dist\update\mc-anime-update.json'
if (Test-Path $mf) {
    $j = Get-Content $mf -Raw -Encoding UTF8 | ConvertFrom-Json
    $patchPath = Join-Path $root ('dist\update\' + $j.patch)
    Put-Object $patchPath $j.patch | Out-Null
    $mp = @($j.modpacks)[0]
    if ($mp) {
        $mpPath = Join-Path $root ('dist\update\' + $mp.file)
        Put-Object $mpPath $mp.file | Out-Null
    }
}

if (-not $SkipClient) {
    Put-Object 'dist\release\mc-anime-client.zip' 'mc-anime-client.zip' | Out-Null
}

if ($PublicBase) {
    Write-Host ''
    Write-Host ('=== 公开访问校验（' + $PublicBase + '）===') -ForegroundColor Cyan
    foreach ($k in @('mc-anime-update.json', 'mc-anime-client.zip')) {
        $u = $PublicBase.TrimEnd('/') + '/' + $k
        $r = & $curl -sS -I -m 25 -o $null -w '%{http_code} %{size_download}' $u 2>&1
        Write-Host ('  ' + $k.PadRight(40) + $r)
    }
}
Write-Host 'DONE' -ForegroundColor Green
