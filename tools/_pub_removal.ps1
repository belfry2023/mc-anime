$ErrorActionPreference = 'Continue'
$tools = $PSScriptRoot
$root = Split-Path -Parent $tools
Set-Location $root

Write-Host '[1/7] 语法检查（跳过已删除的 story.js）'
$node = 'C:\nvm4w\nodejs\node.exe'
$bad = 0
foreach ($dir in @('game\.minecraft\kubejs\server_scripts', 'game\.minecraft\kubejs\client_scripts', 'game\.minecraft\kubejs\startup_scripts')) {
  Get-ChildItem $dir -Filter *.js -File | ForEach-Object {
    & $node --check $_.FullName 2>&1 | Out-Null
    if ($LASTEXITCODE -ne 0) { Write-Host ('  FAIL: ' + $_.Name); $bad++ }
  }
}
if ($bad -gt 0) { Write-Host '  语法错误，终止'; exit 1 }
Write-Host '  OK'

Write-Host '[2/7] 同步到 payload（并删除剧情脚本）'
foreach ($t in @('dist\release\payload\game\.minecraft\kubejs', 'dist\mc-anime-client\payload\game\.minecraft\kubejs')) {
  if (Test-Path $t) {
    foreach ($f in @('server_scripts\story.js', 'client_scripts\story_key_input.js')) {
      Remove-Item (Join-Path $t $f) -Force -ErrorAction SilentlyContinue
    }
    robocopy 'game\.minecraft\kubejs\server_scripts' (Join-Path $t 'server_scripts') /E /NFL /NDL /NJH /NJS /NP | Out-Null
    robocopy 'game\.minecraft\kubejs\client_scripts' (Join-Path $t 'client_scripts') /E /NFL /NDL /NJH /NJS /NP | Out-Null
    robocopy 'game\.minecraft\kubejs\startup_scripts' (Join-Path $t 'startup_scripts') /E /NFL /NDL /NJH /NJS /NP | Out-Null
  }
}
Write-Host '  OK'

Write-Host '[3/7] 提交源码'
cmd /c 'git add -A'
cmd /c 'git commit -m "chore(story): 移除主线剧情系统，脚本归档到 剧情存档/"'

Write-Host '[4/7] 生成补丁与清单（本地）'
& powershell.exe -NoProfile -ExecutionPolicy Bypass -File (Join-Path $tools 'make-update.ps1') -Notes '移除主线剧情系统（story.js / story_key_input.js 及键盘注册）。剧情脚本与设定文档已归档到仓库「剧情存档」目录；世界里的剧情 NPC、魔女、钟楼与营地不受影响，可用 /kill 与 /fill 自行清理。'

Write-Host '[5/7] 上传到 OSS'
. (Join-Path $tools 'oss-keys.local.ps1')
& powershell.exe -NoProfile -ExecutionPolicy Bypass -File (Join-Path $tools 'oss-upload.ps1') -AccessKeyId $AccessKeyId -AccessKeySecret $AccessKeySecret -Bucket 'mc-anime' -OnlyAssets -SkipModpacks

Write-Host '[6/7] 写版本号'
$mf = Join-Path $root 'dist\update\mc-anime-update.json'
$build = (Get-Content $mf -Raw -Encoding UTF8 | ConvertFrom-Json).build
Set-Content -Path (Join-Path $root 'update-build.txt') -Value $build -Encoding ASCII -NoNewline
Set-Content -Path (Join-Path $root 'game\.minecraft\update-build.txt') -Value $build -Encoding ASCII -NoNewline
Write-Host ('      build = ' + $build)
cmd /c 'git add -A'
cmd /c ('git commit -m "chore: 版本号 ' + $build + '"')

Write-Host '[7/7] 推送'
Set-Location $root
& 'C:\Users\belfry\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\python\python.exe' 'tools\push_exact.py'
Write-Host 'DONE'
