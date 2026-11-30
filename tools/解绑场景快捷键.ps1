# 清理与本包键位冲突的第三方快捷键
# 1) CustomNPCs 场景键（小键盘 1/2/3/0）→ 解绑
# 2) SexMod 自定义界面（小键盘 5）→ 改到 Ctrl+小键盘 5
# 3) 旧版 mc_anime.* 残留键位 → 删除
# 用法：先完全退出游戏 → 双击「解绑场景快捷键.bat」
$ErrorActionPreference = 'Stop'
$opt = Join-Path $PSScriptRoot '..\game\.minecraft\options.txt'
if (-not (Test-Path $opt)) { $opt = 'C:\Users\belfry\workspaceRE\mc-anime\game\.minecraft\options.txt' }
if (-not (Test-Path $opt)) { Write-Host "找不到 options.txt：$opt" -ForegroundColor Red; Read-Host '回车退出'; exit 1 }

$running = Get-Process javaw -ErrorAction SilentlyContinue
if ($running) {
  Write-Host '游戏还在运行：请先完全退出游戏（否则退出时会把改动覆盖回去）。' -ForegroundColor Yellow
  Read-Host '退出游戏后按回车继续'
  if (Get-Process javaw -ErrorAction SilentlyContinue) { Write-Host 'javaw 仍在运行，已放弃。' -ForegroundColor Red; Read-Host '回车退出'; exit 1 }
}

Copy-Item $opt ($opt + '.bak') -Force
$lines = [System.IO.File]::ReadAllLines($opt, [System.Text.Encoding]::UTF8)
$out = New-Object System.Collections.Generic.List[string]
$changed = 0
foreach ($l in $lines) {
  if ($l -match '^key_Scene') {
    $out.Add(($l -replace ':(key\..*)$', ':key.keyboard.unknown')); $changed++; continue
  }
  if ($l -match '^key_key\.mc_anime\.') { $changed++; continue }
  if ($l -match '^key_key\.sexmod\.customize:key\.keyboard\.keypad\.5$') {
    $out.Add('key_key.sexmod.customize:key.keyboard.keypad.5:CONTROL'); $changed++; continue
  }
  $out.Add($l)
}
[System.IO.File]::WriteAllLines($opt, $out, (New-Object System.Text.UTF8Encoding($false)))
Write-Host "已处理 $changed 行（备份：options.txt.bak）" -ForegroundColor Green
Write-Host ''
Write-Host '现在重新启动游戏，键位如下：' -ForegroundColor Green
Write-Host '  小键盘 1/2/3/4        圣女 / 斯塔·柏 / 纸板狐 / 魔法女仆 —— 大招'
Write-Host '  Shift+小键盘 1/2/3/4  同一位置的「技能」（解 / 苍赫连击 / 压制射击 / 居合突）'
Write-Host '  小键盘 5 = 集火，6 = 全队合击，7 = 停手，8 = 自动，9 = 护卫，0 = 撤退，. = 状态'
Write-Host '  （SexMod 的自定义界面已改到 Ctrl+小键盘 5）'
Read-Host '回车退出'
