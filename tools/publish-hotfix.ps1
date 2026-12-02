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
$notes = '修复「窗口空白、什么都不显示」：上一版把 bat 的全部输出重定向进了 run-log.txt，连「现在更新吗？(Y/n)」的提示也被藏进日志，窗口看起来是空白并且卡在等输入。现在 bat 改为 GBK 中文、正常显示进度与提示（窗口里看得到），脚本内部把同样的内容同时写进 run-log.txt，出错必定停住等待按键。'
$mk = Join-Path $PSScriptRoot 'make-update.ps1'
& $mk -Notes $notes -Upload
Write-Host '--- 发布完成 ---'
Get-Content (Join-Path $root 'dist\update\mc-anime-update.json') -Raw -Encoding UTF8 | Select-Object -First 1
