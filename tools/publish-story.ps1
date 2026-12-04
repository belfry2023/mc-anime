# 发布主线剧情《潮汐协议》——story.js + 长篇剧本
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root
$node = 'C:\nvm4w\nodejs\node.exe'
$py = 'C:\Users\belfry\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\python\python.exe'

Write-Host '[1/7] 语法检查'
& $node --check 'game\.minecraft\kubejs\server_scripts\story.js'
if ($LASTEXITCODE -ne 0) { throw 'story.js 语法错误' }
Write-Host '      OK'

Write-Host '[2/7] 同步到 payload'
$src = 'game\.minecraft\kubejs\server_scripts'
$dst = 'dist\release\payload\game\.minecraft\kubejs\server_scripts'
Copy-Item (Join-Path $src 'story.js') (Join-Path $dst 'story.js') -Force
foreach ($doc in @('游戏主线剧情-长篇.md', '游戏主线剧情.md')) {
    $p = Join-Path $root $doc
    if (Test-Path $p) { Copy-Item $p (Join-Path $root "dist\release\payload\$doc") -Force }
}
Write-Host '      OK'

Write-Host '[3/7] git 提交'
$ErrorActionPreference = 'Continue'
cmd /c 'git add -A' | Out-Null
cmd /c 'git commit -m "feat(story): 《潮汐协议》四幕主线（点灯核销/名字簿/女仆的账/昭）+ 星之魔女三阶段 Boss + 四结局"' 2>&1 | Select-Object -Last 2
$ErrorActionPreference = 'Stop'

Write-Host '[4/7] 生成并上传补丁（GitHub）'
$notes = '主线剧情《潮汐协议》重做：四幕任务链（点灯即核销名字、名字簿、女仆的账、昭的独白）、可点击对话与分支、章节氛围演出、星之魔女三阶段 Boss、四个结局。/mkstory 查看进度，/mknpc 召唤 NPC，/mkstart 开始，/mkreset 重来。'
& powershell.exe -NoProfile -ExecutionPolicy Bypass -File tools\make-update.ps1 -Notes $notes -Upload 2>&1 | Select-Object -Last 12

$mf = Join-Path $root 'dist\update\mc-anime-update.json'
$m = [System.IO.File]::ReadAllText($mf, [System.Text.Encoding]::UTF8) | ConvertFrom-Json
$build = $m.build
Write-Host ("      build = $build")
Write-Host ("      文件 = " + (($m.files | ForEach-Object { $_ }) -join ', '))

Write-Host '[5/7] 上传到 OSS'
. (Join-Path $PSScriptRoot 'oss-keys.local.ps1')
& powershell.exe -NoProfile -ExecutionPolicy Bypass -File tools\oss-upload.ps1 -AccessKeyId $AccessKeyId -AccessKeySecret $AccessKeySecret -Bucket 'mc-anime' -OnlyAssets -SkipModpacks 2>&1 | Select-Object -Last 10

Write-Host '[6/7] 写版本号'
foreach ($p in @(
    (Join-Path $root 'update-build.txt'),
    (Join-Path $root 'game\.minecraft\update-build.txt'),
    (Join-Path $root 'dist\release\payload\update-build.txt')
)) { [System.IO.File]::WriteAllText($p, $build, (New-Object System.Text.UTF8Encoding($false))) }
Write-Host ("      update-build.txt = $build")

Write-Host '[7/7] 推送 git'
& powershell.exe -NoProfile -ExecutionPolicy Bypass -File tools\push-via-api.ps1 -Squash 2>&1 | Select-Object -Last 6
& $py 'tools\push_exact.py' 2>&1 | Select-Object -Last 6

Write-Host 'PUBLISH-STORY-DONE'
