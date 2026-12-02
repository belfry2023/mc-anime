$ErrorActionPreference = 'Stop'
$root = 'C:\Users\belfry\workspaceRE\mc-anime'
Set-Location $root
. (Join-Path $root 'tools\oss-keys.local.ps1')

Write-Host '[1/5] 同步配置到 payload…'
$cfgRel = 'game\.minecraft\config\epicysm\config.json'
$cfgSrc = Join-Path $root $cfgRel
$cfgDst = Join-Path $root 'dist\release\payload\game\.minecraft\config\epicysm\config.json'
if (Test-Path (Split-Path $cfgDst -Parent)) { Copy-Item $cfgSrc $cfgDst -Force }
$txt = [System.IO.File]::ReadAllText($cfgSrc, [System.Text.Encoding]::UTF8)
if ($txt -notmatch '"skeleton_overlay"\s*:\s*false') { throw '配置里 skeleton_overlay 还不是 false' }
& 'C:\nvm4w\nodejs\node.exe' --check 'game\.minecraft\kubejs\server_scripts\gamerules.js'
if ($LASTEXITCODE -ne 0) { throw 'gamerules.js 语法错误' }
Write-Host '       OK'

Write-Host '[2/5] git 提交…'
$ErrorActionPreference = 'Continue'
cmd /c 'git add -A' | Out-Null
cmd /c 'git commit -m "fix(epicysm): 关闭 skeleton_overlay，修复锁定目标时骨骼不匹配导致的客户端闪退"' 2>&1 | Select-Object -Last 2
$ErrorActionPreference = 'Stop'

Write-Host '[3/5] 生成并上传补丁（GitHub）…'
$notes = '修复玩家按锁定键（G）时客户端闪退：EpicYSM 不再把 YSM 模型骨架交给 Epic Fight 摆姿势（skeleton_overlay 关闭），避免锁定动画命中不存在的关节；同时新增 /mkgamerule 自动开启死亡不掉落。'
& powershell.exe -NoProfile -ExecutionPolicy Bypass -File (Join-Path $root 'tools\make-update.ps1') -Notes $notes -Upload 2>&1 | Select-Object -Last 12

$mf = Join-Path $root 'dist\update\mc-anime-update.json'
$m = [System.IO.File]::ReadAllText($mf, [System.Text.Encoding]::UTF8) | ConvertFrom-Json
$build = $m.build
Write-Host ("        build = $build")
Write-Host ("        文件 = " + (($m.files | ForEach-Object { $_ }) -join ', '))

Write-Host '[4/5] 上传到 OSS（补丁 + 清单 + 脚本）…'
& powershell.exe -NoProfile -ExecutionPolicy Bypass -File (Join-Path $root 'tools\oss-upload.ps1') -AccessKeyId $AccessKeyId -AccessKeySecret $AccessKeySecret -Bucket 'mc-anime' -OnlyAssets -SkipModpacks 2>&1 | Select-Object -Last 10

Write-Host '[5/5] 写版本号…'
foreach ($p in @(
    (Join-Path $root 'update-build.txt'),
    (Join-Path $root 'game\.minecraft\update-build.txt'),
    (Join-Path $root 'dist\release\payload\update-build.txt')
)) { Set-Content -Path $p -Value $build -Encoding ASCII }
Write-Host ("       update-build.txt = $build")

Write-Host 'ALLDONE'
