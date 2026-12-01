# 发布：更新器加固（中文说明写在脚本内，不走命令行传参）
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

$notes = '【重要】修复「能下载但不是合法 JSON」的真因：PowerShell 5.1 会把 curl 的输出按 GBK 解码，UTF-8 清单里的中文变乱码、连引号都被吃掉。现在清单一律先落地成文件再用 UTF-8 读回，中文说明恢复正常。此前的「清单格式异常/传入的对象无效」都源于此。'

& powershell.exe -NoProfile -ExecutionPolicy Bypass -File (Join-Path $PSScriptRoot 'make-update.ps1') -Notes $notes -Upload
if ($LASTEXITCODE -ne 0) { throw ('make-update 失败，退出码 ' + $LASTEXITCODE) }

$keys = Join-Path $PSScriptRoot 'oss-keys.local.ps1'
if (-not (Test-Path $keys)) { throw '缺少 tools\oss-keys.local.ps1' }
$rawKeys = Get-Content $keys -Raw
$AccessKeyId = ([regex]"AccessKeyId\s*=\s*'([^']+)'").Match($rawKeys).Groups[1].Value
$AccessKeySecret = ([regex]"AccessKeySecret\s*=\s*'([^']+)'").Match($rawKeys).Groups[1].Value
if (-not $AccessKeyId -or -not $AccessKeySecret) { throw '读取 OSS 密钥失败' }

& powershell.exe -NoProfile -ExecutionPolicy Bypass -File (Join-Path $PSScriptRoot 'oss-upload.ps1') `
    -AccessKeyId $AccessKeyId -AccessKeySecret $AccessKeySecret -Bucket 'mc-anime' -Endpoint 'oss-cn-hangzhou.aliyuncs.com' -OnlyAssets
if ($LASTEXITCODE -ne 0) { throw ('oss-upload 失败，退出码 ' + $LASTEXITCODE) }

Write-Host ''
Write-Host '  发布完成（GitHub 补丁 + 清单，OSS 同步）' -ForegroundColor Green
