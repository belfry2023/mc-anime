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
cmd /c 'git commit -m "feat(storm): /mkstorm now summons at phase 2 by default, adds small/normal/big/huge/max and phase <0-4> subcommands"' | Out-Null
cmd /c 'git log --oneline -1'

try {
  & powershell.exe -NoProfile -ExecutionPolicy Bypass -File (Join-Path $root 'tools\make-update.ps1') `
    -Notes '凋灵风暴体型可调了：/mkstorm 默认召唤「进化毁灭者」阶段（不再是一开始的小体型），新增 /mkstorm small|normal|big|huge|max 直接选体型、/mkstorm phase <0-4> 给场上已有的风暴改阶段（0 最小 ~ 4 进化吞噬者最大）。' -Upload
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
