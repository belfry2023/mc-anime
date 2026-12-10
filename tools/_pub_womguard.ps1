$ErrorActionPreference = 'Stop'
$root = 'C:\Users\belfry\workspaceRE\mc-anime'
Set-Location $root

$src = Join-Path $root 'game\.minecraft\kubejs'
foreach ($dst in @((Join-Path $root 'dist\release\payload\game\.minecraft\kubejs'),
                   (Join-Path $root 'dist\mc-anime-client\payload\game\.minecraft\kubejs'))) {
  if (Test-Path $dst) {
    robocopy $src $dst /E /NFL /NDL /NJH /NJS /NP | Out-Null
    Write-Host "[sync] $dst"
  }
}

cmd /c 'git add -A' | Out-Null
cmd /c 'git commit -m "fix(wom): maids can no longer hold Weapo of Miracles weapons (WoM animation events cast Entity to Player -> client ClassCastException crash); add /mkwomscan and /mkwomclean"' | Out-Null
cmd /c 'git log --oneline -1'

try {
  & powershell.exe -NoProfile -ExecutionPolicy Bypass -File (Join-Path $root 'tools\make-update.ps1') `
    -Notes '修闪退：女仆拿「Weapons of Miracles(奇迹武器)」的武器会崩客户端（WoM 的动画事件把实体强转成玩家，女仆播放就报 ClassCastException，牛奶/契约物品会触发它）。现在加了自动守卫：女仆手上或背包里一旦出现 wom: 武器，会立刻收下丢在脚边并提示；另有 /mkwomscan 只查看、/mkwomclean 手动清理。想用 WoM 武器请自己拿，别交给女仆。' -Upload
} catch {
  Write-Host "[warn] make-update: $_"
}

. (Join-Path $root 'tools\oss-keys.local.ps1')
& powershell.exe -NoProfile -ExecutionPolicy Bypass -File (Join-Path $root 'tools\oss-upload.ps1') `
  -AccessKeyId $AccessKeyId -AccessKeySecret $AccessKeySecret -Bucket 'mc-anime' -OnlyAssets -SkipModpacks

$all = Get-Content (Join-Path $root 'dist\update\mc-anime-update.json') -Raw -Encoding UTF8 | ConvertFrom-Json
foreach ($f in @((Join-Path $root 'update-build.txt'), (Join-Path $root 'game\.minecraft\update-build.txt'))) {
  [System.IO.File]::WriteAllText($f, $all.build, (New-Object System.Text.UTF8Encoding($false)))
}
Write-Host "[build] $($all.build)"
Write-Host "[patch] $($all.patch)  bytes=$($all.patch_bytes)"

& 'C:\Users\belfry\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\python\python.exe' (Join-Path $root 'tools\push_exact.py')
