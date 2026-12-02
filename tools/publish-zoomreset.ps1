$ErrorActionPreference = 'Stop'
$root = 'C:\Users\belfry\workspaceRE\mc-anime'
Set-Location $root

$node = 'C:\nvm4w\nodejs\node.exe'
& $node --check 'game\.minecraft\kubejs\client_scripts\tacz_input.js'
if ($LASTEXITCODE -ne 0) { throw 'tacz_input.js 语法错误' }
& $node --check 'game\.minecraft\kubejs\server_scripts\tacz_zoom.js'
if ($LASTEXITCODE -ne 0) { throw 'tacz_zoom.js 语法错误' }

Write-Host '=== 1. 同步到 payload / patch ==='
$pairs = @(
    @{ src = 'game\.minecraft\kubejs'; dst = 'dist\release\payload\game\.minecraft\kubejs' },
    @{ src = 'game\.minecraft\kubejs'; dst = 'dist\mc-anime-client\payload\game\.minecraft\kubejs' }
)
foreach ($p in $pairs) {
    if (Test-Path $p.dst) {
        robocopy $p.src $p.dst /E /NFL /NDL /NJH /NJS /NP | Out-Null
        Write-Host ('  已同步 -> ' + $p.dst)
    }
}

Write-Host '=== 2. git 提交 ==='
git add -A -- 'game/.minecraft/kubejs/client_scripts/tacz_input.js' 'game/.minecraft/kubejs/server_scripts/tacz_zoom.js'
git commit -q -m "fix(tacz): 开镜自动复位到最小倍率，最高档右键直接回腰射" 2>&1 | Out-Null
git log --oneline -1

Write-Host '=== 3. 发布增量补丁（GitHub）==='
$notes = '倍镜手感第二轮：①开镜瞬间自动把瞄具档位复位到最小倍率（之前会停在上一局的最高档）；②在最高档按右键直接回腰射，不再先绕一圈最小倍率，关镜零延迟；③单档瞄具/机瞄按一下立刻退镜。需要完全退出游戏重开（客户端脚本 + 服务端脚本同时生效）。'
& powershell.exe -NoProfile -ExecutionPolicy Bypass -File 'tools\make-update.ps1' -Notes $notes -Upload
if ($LASTEXITCODE -ne 0) { throw 'make-update 失败' }

Write-Host '=== 4. 上传到阿里云 OSS ==='
. (Join-Path $root 'tools\oss-keys.local.ps1')
& powershell.exe -NoProfile -ExecutionPolicy Bypass -File 'tools\oss-upload.ps1' -AccessKeyId $AccessKeyId -AccessKeySecret $AccessKeySecret -Bucket 'mc-anime' -OnlyAssets -SkipModpacks
if ($LASTEXITCODE -ne 0) { Write-Host '  [警告] OSS 上传返回非 0，请检查' }

Write-Host '=== 5. 本机版本号 ==='
$m = Get-Content 'dist\update\mc-anime-update.json' -Raw -Encoding UTF8 | ConvertFrom-Json
$m.build | Set-Content 'update-build.txt' -Encoding ASCII -NoNewline
$m.build | Set-Content 'game\.minecraft\update-build.txt' -Encoding ASCII -NoNewline
Write-Host ('  版本 -> ' + $m.build)
Write-Host '完成。'
