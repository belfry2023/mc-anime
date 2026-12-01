# 发布：更新器加固（中文说明写在脚本内，不走命令行传参）
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

$notes = '修复「双击后窗口一片空白/看不到任何输出」：启动游戏.bat、检查更新.bat 改为前台交互式（不再把输出重定向进 run-log.txt），窗口会显示中文横幅和「现在更新吗？(Y/N)」；检查网络.bat 跑完自动用记事本打开 net-log.txt。'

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
