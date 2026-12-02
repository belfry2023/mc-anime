# 一次性发布脚本：先生成/上传增量更新清单，再把「载具内容包」登记进清单。
# 注意：中文提示写在脚本里（不要从命令行传中文参数，powershell.exe -File 会把中文参数转成乱码）。
$ErrorActionPreference = 'Stop'
$root = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$inner = Join-Path $root 'tools\make-update.ps1'
$modpack = Join-Path $root 'tools\make-modpack.ps1'
$ps = Join-Path $env:SystemRoot 'System32\WindowsPowerShell\v1.0\powershell.exe'

Write-Host '=== 1/2 发布增量补丁（含新版更新器） ===' -ForegroundColor Cyan
& $ps -NoProfile -ExecutionPolicy Bypass -File $inner -Notes '更新器支持内容包：以后加载具/模组，朋友开游戏按 Y 就会自动装好' -Upload
if ($LASTEXITCODE -ne 0) { throw ('make-update 失败：' + $LASTEXITCODE) }

Write-Host '=== 2/2 登记载具内容包 ===' -ForegroundColor Cyan
& $ps -NoProfile -ExecutionPolicy Bypass -File $modpack `
    -Id 'vehicles' `
    -Title '载具内容包：卓越前线 + Frontline Combat Pack' `
    -Version '20261201.1' `
    -Notes '新增坦克/步战/战机/直升机/火炮/快艇等约 90 台载具；已关闭载具炸方块' `
    -Files 'game/.minecraft/mods/superbwarfare-0.8.9.2-mc1.20.1-all.jar,game/.minecraft/mods/kotlinforforge-4.12.0-all.jar,game/.minecraft/mods/fcp-2.0.0.jar,game/.minecraft/config/superbwarfare-client.toml,game/.minecraft/config/superbwarfare-common.toml,game/.minecraft/config/fcp-common.toml,game/.minecraft/config/fcp-vpb-integration.json,game/.minecraft/defaultconfigs/superbwarfare-server.toml' `
    -Upload
if ($LASTEXITCODE -ne 0) { throw ('make-modpack 失败：' + $LASTEXITCODE) }

$man = Join-Path $root 'dist\update\mc-anime-update.json'
$txt = [System.IO.File]::ReadAllText($man, [System.Text.Encoding]::UTF8)
$obj = $txt | ConvertFrom-Json
Write-Host '=== 清单校验 ===' -ForegroundColor Green
Write-Host ('build     = ' + $obj.build)
Write-Host ('patch     = ' + $obj.patch + '  (' + $obj.patch_bytes + ' 字节)')
foreach ($m in @($obj.modpacks)) { Write-Host ('modpack   = ' + $m.id + ' ' + $m.title + ' v' + $m.version + '  ' + $m.bytes + ' 字节') }
Write-Host ('notes     = ' + $obj.notes)
