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
cmd /c 'git commit -m "perf: maid_build 锤子门禁、bots 只扫有玩家维度+20tick 缓存、wave 去掉 96 格全实体统计、轮廓包去重、领域场景早退、粒子合包与 playSound；TACZ/EpicFight/TLM 视觉配置降级"'

Write-Host '[4/6] 生成补丁与清单'
& powershell.exe -NoProfile -ExecutionPolicy Bypass -File (Join-Path $tools 'make-update.ps1') -Notes '流畅度优化：停止无意义的每 tick 扫描（女仆自动施工改为手持锤子才工作、枪械 AI 只处理有玩家的维度并缓存实体表、浪潮不再每秒做 96 格全实体统计、队友轮廓只在变化时发包、领域场景无人时早退、战斗特效粒子从几十个包合成一个并改用 playSound）；并关闭 TACZ 枪口烟/命中粒子/热成像、EpicFight 血液与砸地特效、女仆聊天气泡，渲染距离 12→10、模拟距离 12→8、实体渲染距离 0.75。'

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
