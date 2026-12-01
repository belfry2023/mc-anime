# 发布热修：bat 一闪就没（pause 被中文行吃掉）+ 启动器异常日志
$ErrorActionPreference = 'Stop'
$root = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$payload = Join-Path $root 'dist\release\payload'
$client = Join-Path $root 'dist\mc-anime-client\payload'

# 1) 同步最新启动器与 bat 到 payload
foreach ($dest in @($payload, $client)) {
    if (-not (Test-Path $dest)) { continue }
    Copy-Item (Join-Path $root 'launch-game.ps1') (Join-Path $dest 'launch-game.ps1') -Force
    Copy-Item (Join-Path $root 'check-update.ps1') (Join-Path $dest 'check-update.ps1') -Force
    foreach ($b in @('启动游戏.bat', '启动.bat', '检查更新.bat')) {
        Copy-Item (Join-Path $root $b) (Join-Path $dest $b) -Force
    }
    Write-Host "[ok] 已同步 -> $dest"
}

# 2) 发补丁
$notes = '修复「双击没反应、窗口一闪就没」：启动游戏.bat 的末尾中文行把 pause 吞掉了，导致窗口直接关闭、看不到任何报错；现在 bat 改为纯英文并必定停住，启动过程的全部输出会写进安装目录的 run-log.txt。启动器也加了异常捕获（出错会红字提示并停住）。'
$mk = Join-Path $PSScriptRoot 'make-update.ps1'
& $mk -Notes $notes -Upload
Write-Host '--- 发布完成 ---'
Get-Content (Join-Path $root 'dist\update\mc-anime-update.json') -Raw -Encoding UTF8 | Select-Object -First 1
