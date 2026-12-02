$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

# 1) 同步脚本到 payload
$src = Join-Path $root 'game\.minecraft\kubejs\client_scripts\tacz_input.js'
$dst = Join-Path $root 'dist\release\payload\game\.minecraft\kubejs\client_scripts\tacz_input.js'
Copy-Item $src $dst -Force
Write-Host '  同步 tacz_input.js -> payload'

# 2) 提交
git add -A | Out-Null
git commit -q -m 'fix(tacz): 最高倍率按右键直接回腰射，不再先绕一圈最小倍率' 2>$null
Write-Host ('  HEAD = ' + (git rev-parse --short HEAD).Trim())

# 3) 发布补丁（中文说明写在脚本里，命令行传中文会被转成 GBK）
$notes = '倍镜手感修复：在最高倍率下再按右键，现在会直接回到腰射，不再先闪一下最小倍率再退出（第一次使用某把枪时需要先切一圈让它记住档位，之后就都是瞬退）。'
& powershell.exe -NoProfile -ExecutionPolicy Bypass -File (Join-Path $root 'tools\make-update.ps1') -Notes $notes -Upload
if ($LASTEXITCODE -ne 0) { throw 'make-update 失败' }

# 4) 同步到阿里云 OSS（跳过 217MB 载具包）
& powershell.exe -NoProfile -ExecutionPolicy Bypass -File (Join-Path $root 'tools\oss-upload.ps1') -SkipModpacks
if ($LASTEXITCODE -ne 0) { Write-Host '  OSS 上传有报错，继续' }

Write-Host '=== 完成 ==='
