$ErrorActionPreference = 'Stop'
$root = 'C:\Users\belfry\workspaceRE\mc-anime'
Set-Location $root
. (Join-Path $root 'tools\oss-keys.local.ps1')

Write-Host '[1/8] 语法检查…'
$node = 'C:\nvm4w\nodejs\node.exe'
& $node --check 'game\.minecraft\kubejs\server_scripts\tacz_zoom.js'
if ($LASTEXITCODE -ne 0) { throw 'tacz_zoom.js 语法错误' }
& $node --check 'game\.minecraft\kubejs\client_scripts\tacz_input.js'
if ($LASTEXITCODE -ne 0) { throw 'tacz_input.js 语法错误' }

Write-Host '[2/8] 同步到 payload…'
$src = Join-Path $root 'game\.minecraft\kubejs'
$dst = Join-Path $root 'dist\release\payload\game\.minecraft\kubejs'
if (-not (Test-Path $dst)) { New-Item -ItemType Directory -Path $dst -Force | Out-Null }
Copy-Item (Join-Path $src 'server_scripts\tacz_zoom.js') (Join-Path $dst 'server_scripts\tacz_zoom.js') -Force
Copy-Item (Join-Path $src 'client_scripts\tacz_input.js') (Join-Path $dst 'client_scripts\tacz_input.js') -Force
Copy-Item (Join-Path $src 'server_scripts\squad_combo.js') (Join-Path $dst 'server_scripts\squad_combo.js') -Force -ErrorAction SilentlyContinue
Write-Host '       OK'

Write-Host '[3/8] git 提交…'
$ErrorActionPreference = 'Continue'
cmd /c 'git add -A' | Out-Null
$msg = 'fix(tacz): 倍镜复位不再播报提示（静默复位）'
cmd /c ('git commit -m "' + $msg + '"') 2>&1 | Select-Object -Last 2
$ErrorActionPreference = 'Stop'

Write-Host '[4/8] 生成并上传补丁（GitHub）…'
$notes = '倍镜修复微调：开镜自动复位到最小倍率时不再刷聊天栏提示，全程静默。'
& powershell.exe -NoProfile -ExecutionPolicy Bypass -File (Join-Path $root 'tools\make-update.ps1') -Notes $notes -Upload 2>&1 | Select-Object -Last 12

$mf = Join-Path $root 'dist\update\mc-anime-update.json'
$m = [System.IO.File]::ReadAllText($mf, [System.Text.Encoding]::UTF8) | ConvertFrom-Json
$build = $m.build
Write-Host ("        build = $build")

Write-Host '[5/8] 上传到 OSS（补丁 + 清单 + 脚本）…'
& powershell.exe -NoProfile -ExecutionPolicy Bypass -File (Join-Path $root 'tools\oss-upload.ps1') -AccessKeyId $AccessKeyId -AccessKeySecret $AccessKeySecret -Bucket 'mc-anime' -OnlyAssets -SkipModpacks 2>&1 | Select-Object -Last 10

Write-Host '[6/8] 写版本号…'
foreach ($p in @(
    (Join-Path $root 'update-build.txt'),
    (Join-Path $root 'game\.minecraft\update-build.txt'),
    (Join-Path $root 'dist\release\payload\update-build.txt')
)) { Set-Content -Path $p -Value $build -Encoding ASCII }
Write-Host ("       update-build.txt = $build")

Write-Host '[7/8] 重打整包…'
$zip = Join-Path $root 'dist\release\mc-anime-client.zip'
Remove-Item $zip -Force -ErrorAction SilentlyContinue
Push-Location (Join-Path $root 'dist\release\payload')
& tar.exe -a -c -f $zip * 2>&1 | Select-Object -Last 2
Pop-Location
$z = Get-Item $zip
Write-Host ("       {0:N0} B" -f $z.Length)

Write-Host '[8/8] 分片上传整包…'
& powershell.exe -NoProfile -ExecutionPolicy Bypass -File (Join-Path $root 'tools\oss-multipart.ps1') -PartSizeMB 32 -File $zip 2>&1 | Select-Object -Last 12

Write-Host 'ALLDONE'
