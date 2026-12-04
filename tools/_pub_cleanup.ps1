$ErrorActionPreference = 'Continue'
$tools = $PSScriptRoot
$root = Split-Path -Parent $tools
Set-Location $root

Write-Host '[1/7] 语法检查'
$node = 'C:\nvm4w\nodejs\node.exe'
$bad = 0
foreach ($dir in @('game\.minecraft\kubejs\server_scripts', 'game\.minecraft\kubejs\client_scripts', 'game\.minecraft\kubejs\startup_scripts')) {
  Get-ChildItem $dir -Filter *.js -File -ErrorAction SilentlyContinue | ForEach-Object {
    & $node --check $_.FullName 2>&1 | Out-Null
    if ($LASTEXITCODE -ne 0) { Write-Host ('  FAIL: ' + $_.Name); $bad++ }
  }
}
if ($bad -gt 0) { Write-Host '  语法错误，终止'; exit 1 }
Write-Host '  OK'

Write-Host '[2/7] 同步到 payload'
foreach ($pl in @('dist\release\payload', 'dist\mc-anime-client\payload')) {
  $mc = Join-Path $pl 'game\.minecraft'
  if (-not (Test-Path $mc)) { continue }
  Get-ChildItem (Join-Path $mc 'mods') -Filter 'JennySP*' -ErrorAction SilentlyContinue | Remove-Item -Force -ErrorAction SilentlyContinue
  Get-ChildItem (Join-Path $mc 'tlm_custom_pack') -Filter 'mc-anime-jenny.zip' -ErrorAction SilentlyContinue | Remove-Item -Force -ErrorAction SilentlyContinue
  Get-ChildItem (Join-Path $mc 'tlm_custom_pack') -Filter '.contract-fox-original-*.bak' -Force -ErrorAction SilentlyContinue | Remove-Item -Force -ErrorAction SilentlyContinue
  foreach ($f in @('server_scripts\jenny.js', 'startup_scripts\squad_keys.js', 'client_scripts\example.js', 'startup_scripts\example.js')) {
    Remove-Item (Join-Path $mc ('kubejs\' + $f)) -Force -ErrorAction SilentlyContinue
  }
  robocopy 'game\.minecraft\kubejs' (Join-Path $mc 'kubejs') /E /NFL /NDL /NJH /NJS /NP | Out-Null
  Copy-Item 'launch-game.ps1' (Join-Path $pl 'launch-game.ps1') -Force
}
Write-Host '  OK'

Write-Host '[3/7] 提交源码'
cmd /c 'git add -A'
cmd /c 'git commit -m "chore: 移除珍妮模组与废弃脚本，启动器清理女仆模型备份垃圾"'

Write-Host '[4/7] 生成补丁与清单（本地）'
$extra = 'game/.minecraft/mods/JennySP-forge-1.20.1-2.7.4.jar,game/.minecraft/tlm_custom_pack/mc-anime-jenny.zip'
& powershell.exe -NoProfile -ExecutionPolicy Bypass -File (Join-Path $tools 'make-update.ps1') -ExtraDelete $extra -Notes '清理与瘦身：移除珍妮（JennySP）模组与 jenny.js，删除废弃脚本（squad_keys.js、KubeJS 示例文件）；启动器启动前自动清理女仆模型包里上百份 .bak 备份垃圾（约 90 MB）。'

$mfPath = Join-Path $root 'dist\update\mc-anime-update.json'
$mf = Get-Content $mfPath -Raw -Encoding UTF8 | ConvertFrom-Json
if ($mf.files.Count -lt 1) { Write-Host ('  清单异常：files=' + $mf.files.Count + '，终止'); exit 1 }
Write-Host ('  清单 OK：files=' + $mf.files.Count + ' deleted=' + $mf.deleted.Count)

Write-Host '[5/7] 上传到 OSS'
. (Join-Path $tools 'oss-keys.local.ps1')
& powershell.exe -NoProfile -ExecutionPolicy Bypass -File (Join-Path $tools 'oss-upload.ps1') -AccessKeyId $AccessKeyId -AccessKeySecret $AccessKeySecret -Bucket 'mc-anime' -OnlyAssets -SkipModpacks

Write-Host '[6/7] 写版本号'
$build = $mf.build
Set-Content -Path (Join-Path $root 'update-build.txt') -Value $build -Encoding ASCII -NoNewline
Set-Content -Path (Join-Path $root 'game\.minecraft\update-build.txt') -Value $build -Encoding ASCII -NoNewline
Write-Host ('      build = ' + $build)
cmd /c 'git add -A'
cmd /c ('git commit -m "chore: 版本号 ' + $build + '"')

Write-Host '[7/7] 推送'
Set-Location $root
& 'C:\Users\belfry\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\python\python.exe' 'tools\push_exact.py'
Write-Host 'DONE'
