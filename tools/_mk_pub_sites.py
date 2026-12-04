# -*- coding: utf-8 -*-
import io

script = r'''$ErrorActionPreference = 'Continue'
$tools = $PSScriptRoot
$root = Split-Path -Parent $tools
Set-Location $root

Write-Host '[1/7] 语法检查'
& 'C:\nvm4w\nodejs\node.exe' --check 'game\.minecraft\kubejs\server_scripts\story.js'
if ($LASTEXITCODE -ne 0) { Write-Host '  语法错误，终止'; exit 1 }
Write-Host '  OK'

Write-Host '[2/7] 同步到 payload'
foreach ($t in @('dist\release\payload\game\.minecraft\kubejs', 'dist\mc-anime-client\payload\game\.minecraft\kubejs')) {
  if (Test-Path (Split-Path -Parent (Split-Path -Parent $t))) {
    robocopy 'game\.minecraft\kubejs\server_scripts' (Join-Path $t 'server_scripts') /E /NFL /NDL /NJH /NJS /NP | Out-Null
    robocopy 'game\.minecraft\kubejs\startup_scripts' (Join-Path $t 'startup_scripts') /E /NFL /NDL /NJH /NJS /NP | Out-Null
    robocopy 'game\.minecraft\kubejs\client_scripts' (Join-Path $t 'client_scripts') /E /NFL /NDL /NJH /NJS /NP | Out-Null
  }
}
Write-Host '  OK'

Write-Host '[3/7] 提交源码'
cmd /c 'git add -A'
cmd /c 'git commit -m "feat(story): NPC 进村庄、钟楼建在村外、给潮汐罗盘问路"'

Write-Host '[4/7] 生成补丁与清单（本地）'
& powershell.exe -NoProfile -ExecutionPolicy Bypass -File (Join-Path $tools 'make-update.ps1') -Notes '剧情地点改造：NPC 搬到最近的村庄（没有村子就在 64 格外扎营），钟楼建在村外 48 格、魔女在钟楼下出场；新增潮汐罗盘（右键问路，显示方向与距离）。'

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
'''

io.open('tools/_pub_sites.ps1', 'w', encoding='utf-8-sig', newline='\r\n').write(script)
print('written')
