$ErrorActionPreference = 'Continue'
$tools = $PSScriptRoot
$root = Split-Path -Parent $tools
Set-Location $root

Write-Host '[1/6] 语法检查'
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

Write-Host '[2/6] 同步到 payload'
foreach ($pl in @('dist\release\payload', 'dist\mc-anime-client\payload')) {
  $mc = Join-Path $pl 'game\.minecraft'
  if (-not (Test-Path $mc)) { continue }
  robocopy 'game\.minecraft\kubejs' (Join-Path $mc 'kubejs') /E /NFL /NDL /NJH /NJS /NP | Out-Null
  foreach ($f in @('config\epicfight-client.toml', 'config\tacz-client.toml', 'config\touhou_little_maid-common.toml', 'options.txt')) {
    $src = Join-Path 'game\.minecraft' $f
    if (Test-Path $src) { Copy-Item $src (Join-Path $mc $f) -Force }
  }
}
Write-Host '  OK'

Write-Host '[3/6] 提交源码'
cmd /c 'git add -A'
cmd /c 'git commit -m "feat(quality): restore high quality visuals"'

Write-Host '[4/6] 生成补丁与清单'
& powershell.exe -NoProfile -ExecutionPolicy Bypass -File (Join-Path $tools 'make-update.ps1') -Notes '画质与表现恢复高质量：渲染距离 12、模拟距离 12、实体渲染距离 1.0、实体阴影开、画质 fancy；TACZ 枪口烟/命中额外粒子/热成像/弹孔存活全部恢复；EpicFight 血液与砸地特效恢复；女仆聊天气泡、说话频率、无敌粒子恢复；战斗特效环形/线性粒子恢复逐点精确发射。仅保留 CPU 侧优化。'

$mfPath = Join-Path $root 'dist\update\mc-anime-update.json'
$mf = Get-Content $mfPath -Raw -Encoding UTF8 | ConvertFrom-Json
if ($mf.files.Count -lt 1) { Write-Host ('  清单异常：files=' + $mf.files.Count); exit 1 }
Write-Host ('  清单 OK：files=' + $mf.files.Count + ' deleted=' + $mf.deleted.Count)

Write-Host '[5/6] 上传到 OSS'
. (Join-Path $tools 'oss-keys.local.ps1')
& powershell.exe -NoProfile -ExecutionPolicy Bypass -File (Join-Path $tools 'oss-upload.ps1') -AccessKeyId $AccessKeyId -AccessKeySecret $AccessKeySecret -Bucket 'mc-anime' -OnlyAssets -SkipModpacks

Write-Host '[6/6] 写版本号并推送'
$build = $mf.build
Set-Content -Path (Join-Path $root 'update-build.txt') -Value $build -Encoding ASCII -NoNewline
Set-Content -Path (Join-Path $root 'game\.minecraft\update-build.txt') -Value $build -Encoding ASCII -NoNewline
Write-Host ('      build = ' + $build)
cmd /c 'git add -A'
cmd /c ('git commit -m "chore: 版本号 ' + $build + '"')
& 'C:\Users\belfry\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\python\python.exe' 'tools\push_exact.py'
Write-Host 'DONE'
