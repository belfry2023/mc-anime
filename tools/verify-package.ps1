# 端到端验收：用「全新电脑安装包」全新装一遍，再启动到主菜单
$ErrorActionPreference = 'Continue'
$root = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$pkg = Join-Path $root 'dist\全新电脑安装包'
$target = Join-Path $root 'dist\verify-install'
$ps = Join-Path $env:SystemRoot 'System32\WindowsPowerShell\v1.0\powershell.exe'

Write-Host '=== 1) 清空目标 ===' -ForegroundColor Cyan
if (Test-Path $target) { Remove-Item $target -Recurse -Force -ErrorAction SilentlyContinue }
New-Item -ItemType Directory -Path $target -Force | Out-Null

Write-Host '=== 2) 跑 setup.ps1 安装 ===' -ForegroundColor Cyan
$answers = @($target, 'VerifyNick', '4', '') -join "`r`n"
$sw = [Diagnostics.Stopwatch]::StartNew()
$answers | & $ps -NoProfile -ExecutionPolicy Bypass -File (Join-Path $pkg 'setup.ps1') 2>&1 | Select-Object -Last 25
$sw.Stop()
Write-Host ('安装耗时 ' + [math]::Round($sw.Elapsed.TotalMinutes, 1) + ' 分钟')

Write-Host '=== 3) 体检安装结果 ===' -ForegroundColor Cyan
$jdk = Join-Path $target 'jdk\jdk-17.0.21+9'
$mods = Join-Path $target 'game\.minecraft\mods'
foreach ($f in @('launch-game.ps1', 'check-update.ps1', '启动游戏.bat', 'game', 'jdk')) {
    Write-Host ('  ' + $f.PadRight(16) + (Test-Path (Join-Path $target $f)))
}
Write-Host ('  jdk 文件数        ' + (@(Get-ChildItem $jdk -Recurse -File -ErrorAction SilentlyContinue).Count) + '   (期望 492)')
Write-Host ('  jdk 大小 MB       ' + [math]::Round(((Get-ChildItem $jdk -Recurse -File -ErrorAction SilentlyContinue | Measure-Object Length -Sum).Sum / 1MB), 1) + '   (期望 303)')
Write-Host ('  mods jar          ' + (@(Get-ChildItem $mods -Filter *.jar -ErrorAction SilentlyContinue).Count) + '   (期望 46)')
Write-Host ('  launch-game.ps1   ' + (Get-Item (Join-Path $target 'launch-game.ps1')).Length + ' 字节   (期望 13383)')
Write-Host ('  check-update.ps1  ' + (Get-Item (Join-Path $target 'check-update.ps1')).Length + ' 字节   (期望 16524)')
Write-Host ('  update-build      ' + (Get-Content (Join-Path $target 'update-build.txt') -Raw).Trim())
Write-Host ('  username.txt      ' + (Get-Content (Join-Path $target 'username.txt') -Raw).Trim())
Write-Host ('  memory.txt        ' + (Get-Content (Join-Path $target 'memory.txt') -Raw).Trim())
$lnk = Join-Path ([Environment]::GetFolderPath('Desktop')) '玩 mc-anime.lnk'
if (Test-Path $lnk) {
    $sh = (New-Object -ComObject WScript.Shell).CreateShortcut($lnk)
    Write-Host ('  桌面快捷方式      ' + $sh.TargetPath + '  args=' + $sh.Arguments)
} else { Write-Host '  桌面快捷方式      无' }

Write-Host '=== 4) 冒烟启动（最多等 180 秒出现 Sound engine started）===' -ForegroundColor Cyan
$env:MC_NO_UPDATE = '1'
$launch = Join-Path $target 'launch-game.ps1'
Start-Process -FilePath $ps -ArgumentList @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', $launch) -WorkingDirectory $target -WindowStyle Minimized | Out-Null
$log = Join-Path $target 'game\.minecraft\logs\latest.log'
$ok = $false
for ($i = 0; $i -lt 60; $i++) {
    Start-Sleep -Seconds 3
    if (Test-Path $log) {
        $hit = Select-String -Path $log -Pattern 'Sound engine started|Loading 5[0-9] mods' -SimpleMatch:$false -ErrorAction SilentlyContinue | Select-Object -Last 1
        if ($hit) { $ok = $true; break }
    }
}
if ($ok) {
    Write-Host '[结果] 启动成功，日志出现：' -ForegroundColor Green
    Get-Content $log -Tail 6 | ForEach-Object { Write-Host ('   ' + $_) }
} else {
    Write-Host '[结果] 没等到启动成功，日志尾部：' -ForegroundColor Red
    if (Test-Path $log) { Get-Content $log -Tail 25 | ForEach-Object { Write-Host ('   ' + $_) } } else { Write-Host '   （连 logs\latest.log 都没生成）' }
}
Get-Process javaw, java -ErrorAction SilentlyContinue | Where-Object { $_.Path -like ($target + '*') } | Stop-Process -Force -ErrorAction SilentlyContinue
Start-Sleep -Seconds 2
Write-Host '=== 5) 清理 ===' -ForegroundColor Cyan
Get-Process javaw, java -ErrorAction SilentlyContinue | Where-Object { $_.Path -like ($target + '*') } | Stop-Process -Force -ErrorAction SilentlyContinue
Write-Host ('占用空间 GB: ' + [math]::Round(((Get-ChildItem $target -Recurse -File -ErrorAction SilentlyContinue | Measure-Object Length -Sum).Sum / 1GB), 2))
