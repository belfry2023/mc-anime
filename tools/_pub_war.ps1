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
cmd /c 'git commit -m "feat(war): war module now destroys terrain (artillery + sapper blasts); enable mobGriefing/tntExplodes"' | Out-Null
cmd /c 'git log --oneline -1'

try {
  & powershell.exe -NoProfile -ExecutionPolicy Bypass -File (Join-Path $root 'tools\make-update.ps1') `
    -Notes '战争模块可以破坏地形了：守军炮兵每 5 秒轰炸敌群、敌军工兵贴近要塞自爆（真炸墙），并新增 /mkwar blast 一键测试；同时开启 mobGriefing / tntExplodes。' -Upload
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
