$ErrorActionPreference = 'Stop'
$root = 'C:\Users\belfry\workspaceRE\mc-anime'
Set-Location $root

# 1) 同步到两个 payload（下次整包用）
foreach ($pl in @((Join-Path $root 'dist\release\payload'), (Join-Path $root 'dist\mc-anime-client\payload'))) {
  if (-not (Test-Path $pl)) { continue }
  Copy-Item (Join-Path $root 'launch-game.ps1') $pl -Force
  Copy-Item (Join-Path $root '键位说明.md') $pl -Force
  Copy-Item (Join-Path $root '统一键位.bat') $pl -Force
  $td = Join-Path $pl 'tools'
  if (-not (Test-Path $td)) { New-Item -ItemType Directory -Force $td | Out-Null }
  Copy-Item (Join-Path $root 'tools\统一键位.ps1') $td -Force
}

# 2) 提交
cmd /c 'git add -A' | Out-Null
cmd /c 'git commit -m "feat(keys): unified keymap (launcher auto-fix + docs + standalone tool)"' | Out-Null
cmd /c 'git log --oneline -1'

# 3) 生成补丁 + 清单
& powershell.exe -NoProfile -ExecutionPolicy Bypass -File (Join-Path $root 'tools\make-update.ps1') `
  -Notes "键位修正（重要）：按你的反馈，持械必需的「检视」回到裸键 H、「枪械交互/装弹匣」回到裸键 O（载具引擎让到 Alt+H）；光影属于次要功能——光影开关保留 Alt+L，光影包选择直接解除。其余方案不变：裸键只留战斗/移动/载具，面板类 Alt+。启动器会在启动前自动修正（最多 31 项，改前备份 options.txt.bak），详见安装目录里的 键位说明.md。"

# 4) 上传（清单 + 补丁 + 辅助脚本）
. (Join-Path $root 'tools\oss-keys.local.ps1')
& powershell.exe -NoProfile -ExecutionPolicy Bypass -File (Join-Path $root 'tools\oss-upload.ps1') `
  -AccessKeyId $AccessKeyId -AccessKeySecret $AccessKeySecret -Bucket 'mc-anime' -OnlyAssets -SkipModpacks

$all = Get-Content (Join-Path $root 'dist\update\mc-anime-update.json') -Raw -Encoding UTF8 | ConvertFrom-Json
foreach ($f in @((Join-Path $root 'update-build.txt'), (Join-Path $root 'game\.minecraft\update-build.txt'))) {
  [System.IO.File]::WriteAllText($f, $all.build, (New-Object System.Text.UTF8Encoding($false)))
}
Write-Host "[build] $($all.build)  [patch] $($all.patch) $($all.patch_bytes) bytes"
Write-Host ("[modpacks] " + ((@($all.modpacks) | ForEach-Object { $_.id + '@' + $_.version }) -join ', '))
