# 发布：更新器来源提示/重试改进（中文说明必须写在脚本内，不能从命令行传）
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

$notes = '更新器加固：清单抓取给 OSS 25 秒（连接 15 秒）× 3 次，全部失败会整轮重试一次；日志记录每个源的失败，方便排障。'

& powershell.exe -NoProfile -ExecutionPolicy Bypass -File (Join-Path $PSScriptRoot 'make-update.ps1') -Notes $notes -Upload
if ($LASTEXITCODE -ne 0) { throw ('make-update 失败，退出码 ' + $LASTEXITCODE) }

# 把补丁与清单同步到 OSS
$keys = Join-Path $PSScriptRoot 'oss-keys.local.ps1'
if (-not (Test-Path $keys)) { throw '缺少 tools\oss-keys.local.ps1（内含 OSS 密钥）' }
$rawKeys = Get-Content $keys -Raw
$AccessKeyId = ([regex]"AccessKeyId\s*=\s*'([^']+)'").Match($rawKeys).Groups[1].Value
$AccessKeySecret = ([regex]"AccessKeySecret\s*=\s*'([^']+)'").Match($rawKeys).Groups[1].Value
if (-not $AccessKeyId -or -not $AccessKeySecret) { throw '读取 OSS 密钥失败' }

& powershell.exe -NoProfile -ExecutionPolicy Bypass -File (Join-Path $PSScriptRoot 'oss-upload.ps1') `
    -AccessKeyId $AccessKeyId -AccessKeySecret $AccessKeySecret -Bucket 'mc-anime' -Endpoint 'oss-cn-hangzhou.aliyuncs.com' -SkipClient
if ($LASTEXITCODE -ne 0) { throw ('oss-upload 失败，退出码 ' + $LASTEXITCODE) }

Write-Host ''
Write-Host '  发布完成（GitHub 补丁 + 清单，OSS 同步）' -ForegroundColor Green
