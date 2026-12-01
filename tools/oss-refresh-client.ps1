param(
    [string]$Build = '20261201.174004',
    [string]$AccessKeyId = '',
    [string]$AccessKeySecret = '',
    [string]$Bucket = 'mc-anime',
    [string]$Endpoint = 'oss-cn-hangzhou.aliyuncs.com'
)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root
# 密钥从本机文件读取（tools\oss-keys.local.ps1，已 gitignore），不写进仓库
$keyFile = Join-Path $PSScriptRoot 'oss-keys.local.ps1'
if (Test-Path $keyFile) { . $keyFile }
if (-not $AccessKeyId -or -not $AccessKeySecret) { throw '缺少 AccessKey：请先创建 tools\oss-keys.local.ps1（内容见 README 或问房主）' }
$curl = Join-Path $env:SystemRoot 'System32\curl.exe'
$sink = Join-Path $env:TEMP 'oss_refresh_sink.txt'

# 1) 让 payload 自带最新脚本与版本号
Set-Content (Join-Path $root 'update-build.txt') $Build -Encoding ASCII
$files = @('check-update.ps1', 'launch-game.ps1', '启动.bat', '启动游戏.bat', '检查更新.bat', '键位说明.md')
foreach ($f in $files) {
    $src = Join-Path $root $f
    if (Test-Path $src) { Copy-Item $src (Join-Path $root ('dist\release\payload\' + $f)) -Force }
}
Copy-Item (Join-Path $root 'update-build.txt') (Join-Path $root 'dist\release\payload\update-build.txt') -Force

# 2) 重打整包
Write-Host '[1/3] 重打整包…'
Push-Location (Join-Path $root 'dist\release\payload')
try {
    & (Join-Path $env:SystemRoot 'System32\tar.exe') -a -c -f '..\mc-anime-client.zip' *
    if ($LASTEXITCODE -ne 0) { throw ('tar 失败：' + $LASTEXITCODE) }
} finally { Pop-Location }
$zip = Join-Path $root 'dist\release\mc-anime-client.zip'
Write-Host ('      ' + [math]::Round((Get-Item $zip).Length / 1MB, 2) + ' MB')

# 3) 上传到 OSS
Write-Host '[2/3] 上传到 OSS…'
$sw = [Diagnostics.Stopwatch]::StartNew()
function OssPut([string]$file, [string]$key) {
    $date = [DateTime]::UtcNow.ToString('r')
    $ct = 'application/octet-stream'
    $s = "PUT`n`n$ct`n$date`n/$Bucket/$key"
    $h = New-Object System.Security.Cryptography.HMACSHA1
    $h.Key = [Text.Encoding]::UTF8.GetBytes($AccessKeySecret)
    $sig = [Convert]::ToBase64String($h.ComputeHash([Text.Encoding]::UTF8.GetBytes($s)))
    $url = "https://$Bucket.$Endpoint/$key"
    $code = & $curl -sS -m 3600 -X PUT -H ("Date: $date") -H ("Content-Type: $ct") -H ("Authorization: OSS $AccessKeyId`:$sig") --upload-file $file -o $sink -w '%{http_code}' $url 2>&1
    $code = ($code | Select-Object -Last 1)
    if ($code -ne '200') { throw ('上传失败 ' + $key + ' HTTP ' + $code) }
}
OssPut $zip 'mc-anime-client.zip'
$sw.Stop()
Write-Host ('      ' + [math]::Round((Get-Item $zip).Length / 1MB, 2) + ' MB 上传完成，用时 ' + [int]$sw.Elapsed.TotalSeconds + ' 秒')

# 4) 校验 + 更新本地安装包目录
Write-Host '[3/3] 校验与收尾…'
& $curl -sS -I -m 30 -o $sink ('https://' + $Bucket + '.' + $Endpoint + '/mc-anime-client.zip') 2>&1 | Out-Null
$remoteLen = ((Get-Content $sink | Where-Object { $_ -match 'Content-Length' }) -replace '\D', '')
$localLen = (Get-Item $zip).Length
Write-Host ('      本地 ' + $localLen + ' B / 远端 ' + $remoteLen + ' B  → ' + $(if ($remoteLen -eq [string]$localLen) { 'MATCH' } else { '不一致！' }))

$pkgZip = Join-Path $root 'dist\全新电脑安装包\mc-anime-client.zip'
if (Test-Path $pkgZip) { Remove-Item $pkgZip -Force -ErrorAction SilentlyContinue }
New-Item -ItemType HardLink -Path $pkgZip -Target $zip | Out-Null
Write-Host '      已硬链接到 dist\全新电脑安装包\mc-anime-client.zip'
Remove-Item $sink -ErrorAction SilentlyContinue
Write-Host 'DONE'
