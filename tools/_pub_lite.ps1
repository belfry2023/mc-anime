$ErrorActionPreference = 'Stop'
$root = 'C:\Users\belfry\workspaceRE\mc-anime'
Set-Location $root

Write-Host '[1/6] 同步 payload'
foreach ($pl in @('dist\release\payload', 'dist\mc-anime-client\payload')) {
  if (-not (Test-Path $pl)) { continue }
  robocopy 'game\.minecraft\kubejs' (Join-Path $pl 'game\.minecraft\kubejs') /E /NFL /NDL /NJH /NJS /NP | Out-Null
  New-Item -ItemType Directory -Force -Path (Join-Path $pl 'tools') | Out-Null
  Copy-Item 'tools\低配优化.ps1' (Join-Path $pl 'tools\低配优化.ps1') -Force
  Copy-Item '低配优化.bat' (Join-Path $pl '低配优化.bat') -Force
  Copy-Item '游玩说明.md' (Join-Path $pl '游玩说明.md') -Force
  Write-Host ("  [sync] " + $pl)
}

Write-Host '[2/6] 提交源码'
cmd /c 'git add -A'
$null = cmd /c 'git commit -m "perf(lite): /mklite 低配模式 + 女仆 WoM 武器改事件拦截 + 低配优化.bat" 2>&1'
cmd /c 'git log --oneline -1'

Write-Host '[3/6] 生成补丁与清单'
$notes = '流畅度与低配优化：1) 新增 /mklite on|off|status 低配模式——一键停掉 CS 机器人、尸潮、攻防、战争炮击、女仆自动施工、凋灵风暴播报等 tick 循环，并把女仆巡逻扫描 10→40 tick、队友同步 5→10 tick、狙击检查 20→40 tick 放宽；2) 女仆禁持 WoM 武器改为纯事件拦截（装备变更时自动丢下 + 右键拦截），不再每 20 tick 扫描全实体；3) 新增根目录「低配优化.bat」，一键把视距/粒子/光影/阴影降到低配档，原设置自动备份；4) 游玩说明补充「卡顿/低配电脑怎么做」。'
& powershell.exe -NoProfile -ExecutionPolicy Bypass -File (Join-Path $root 'tools\make-update.ps1') -Notes $notes

$mfPath = Join-Path $root 'dist\update\mc-anime-update.json'
$mf = Get-Content $mfPath -Raw -Encoding UTF8 | ConvertFrom-Json
Write-Host ('  清单：files=' + $mf.files.Count + ' deleted=' + $mf.deleted.Count + ' build=' + $mf.build)
$names = ($mf.files | ForEach-Object { $_.path }) -join "`n"
foreach ($want in @('game/.minecraft/kubejs/server_scripts/perf.js', 'game/.minecraft/kubejs/server_scripts/maid_wom_guard.js', 'tools/低配优化.ps1', '低配优化.bat', '游玩说明.md')) {
  if ($names -like ('*' + $want + '*')) { Write-Host ('  + ' + $want) } else { Write-Host ('  !! 缺 ' + $want) }
}

Write-Host '[4/6] 上传 OSS'
. (Join-Path $root 'tools\oss-keys.local.ps1')
& powershell.exe -NoProfile -ExecutionPolicy Bypass -File (Join-Path $root 'tools\oss-upload.ps1') -AccessKeyId $AccessKeyId -AccessKeySecret $AccessKeySecret -Bucket 'mc-anime' -OnlyAssets -SkipModpacks

Write-Host '[5/6] 在线校验'
$base = 'https://mc-anime.oss-cn-hangzhou.aliyuncs.com/'
foreach ($u in @('mc-anime-update.json', $mf.patch)) {
  try {
    $r = Invoke-WebRequest -Uri ($base + $u) -Method Head -TimeoutSec 20 -UseBasicParsing
    Write-Host ('  ' + $u + '  HTTP ' + [int]$r.StatusCode + '  bytes=' + $r.Headers['Content-Length'])
  } catch { Write-Host ('  ' + $u + '  失败: ' + $_.Exception.Message) }
}

Write-Host '[6/6] 写版本号并推送'
foreach ($f in @((Join-Path $root 'update-build.txt'), (Join-Path $root 'game\.minecraft\update-build.txt'))) {
  [System.IO.File]::WriteAllText($f, $mf.build, (New-Object System.Text.UTF8Encoding($false)))
}
cmd /c 'git add -A'
$null = cmd /c ('git commit -m "chore: 版本号 ' + $mf.build + '" 2>&1')
& 'C:\Users\belfry\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\python\python.exe' 'tools\push_exact.py'
Write-Host 'DONE'