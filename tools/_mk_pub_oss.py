# -*- coding: utf-8 -*-
import io

script = r'''$ErrorActionPreference = 'Continue'
$tools = $PSScriptRoot
$root = Split-Path -Parent $tools
Set-Location $root

Write-Host '[1/4] 生成补丁与清单（不上传 GitHub）'
& powershell.exe -NoProfile -ExecutionPolicy Bypass -File (Join-Path $tools 'make-update.ps1') -Notes '第四章：真的立一座钟楼，魔女在钟楼下出场；文案改成「打倒星之魔女·陶枝」；多人中途加入会补播当前对话。'

Write-Host '[2/4] 上传到 OSS'
. (Join-Path $tools 'oss-keys.local.ps1')
& powershell.exe -NoProfile -ExecutionPolicy Bypass -File (Join-Path $tools 'oss-upload.ps1') -AccessKeyId $AccessKeyId -AccessKeySecret $AccessKeySecret -Bucket 'mc-anime' -OnlyAssets -SkipModpacks

Write-Host '[3/4] 写版本号'
$mf = Join-Path $root 'dist\update\mc-anime-update.json'
$build = (Get-Content $mf -Raw -Encoding UTF8 | ConvertFrom-Json).build
Set-Content -Path (Join-Path $root 'update-build.txt') -Value $build -Encoding ASCII -NoNewline
Set-Content -Path (Join-Path $root 'game\.minecraft\update-build.txt') -Value $build -Encoding ASCII -NoNewline
Write-Host ('      build = ' + $build)

Write-Host '[4/4] 提交'
cmd /c 'git add -A'
cmd /c ('git commit -m "feat(story): 第四章真建钟楼，魔女在钟楼下出场；多人中途加入补播对话"')
Write-Host 'DONE'
'''

io.open('tools/_pub_oss_only.ps1', 'w', encoding='utf-8-sig', newline='\r\n').write(script)
print('written')
