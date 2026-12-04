# 发布主线剧情补丁（story.js + 文档）
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root
$node = 'C:\nvm4w\nodejs\node.exe'

Write-Host '[1/6] 语法检查'
& $node --check 'game\.minecraft\kubejs\server_scripts\story.js'
if ($LASTEXITCODE -ne 0) { throw 'story.js 语法错误' }
Write-Host '      OK'

Write-Host '[2/6] 同步到 payload'
$src = 'game\.minecraft\kubejs\server_scripts'
$dst = 'dist\release\payload\game\.minecraft\kubejs\server_scripts'
Copy-Item (Join-Path $src 'story.js') (Join-Path $dst 'story.js') -Force
Copy-Item (Join-Path $root '游戏主线剧情.md') (Join-Path 'dist\release\payload' '游戏主线剧情.md') -Force

Write-Host '[3/6] git 提交'
cmd /c 'git add -A' | Out-Null
cmd /c 'git commit -m "feat(story): 主线《潮汐协议》五章 + 可点击对话 + 章节演出 + 誓约门禁"' | Select-Object -Last 2

Write-Host '[4/6] 发增量补丁'
& powershell.exe -NoProfile -ExecutionPolicy Bypass -File tools\make-update.ps1 -Notes '主线剧情《潮汐协议》：五章任务链、可点击对话、分支选择、章节氛围演出、星之魔女三阶段 Boss（/mkstory 查看）' -Upload

Write-Host '[5/6] 传 OSS'
. (Join-Path $PSScriptRoot 'oss-keys.local.ps1')
& powershell.exe -NoProfile -ExecutionPolicy Bypass -File tools\oss-upload.ps1 -AccessKeyId $AccessKeyId -AccessKeySecret $AccessKeySecret -Bucket 'mc-anime' -OnlyAssets -SkipModpacks

Write-Host '[6/6] 写版本号'
$b = ([System.IO.File]::ReadAllText((Join-Path $root 'dist\update\mc-anime-update.json'), [System.Text.Encoding]::UTF8) | ConvertFrom-Json).build
[System.IO.File]::WriteAllText((Join-Path $root 'update-build.txt'), $b, (New-Object System.Text.UTF8Encoding($false)))
[System.IO.File]::WriteAllText((Join-Path $root 'game\.minecraft\update-build.txt'), $b, (New-Object System.Text.UTF8Encoding($false)))
[System.IO.File]::WriteAllText((Join-Path 'dist\release\payload' 'update-build.txt'), $b, (New-Object System.Text.UTF8Encoding($false)))
Write-Host ('      build = ' + $b)
Write-Host 'PUBLISH-STORy-DONE'
