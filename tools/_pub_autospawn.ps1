$ErrorActionPreference = 'Stop'
$root = 'C:\Users\belfry\workspaceRE\mc-anime'
Set-Location $root

$src = Join-Path $root 'game\.minecraft'
foreach ($dst in @((Join-Path $root 'dist\release\payload\game\.minecraft'),
                   (Join-Path $root 'dist\mc-anime-client\payload\game\.minecraft'))) {
  if (Test-Path $dst) {
    robocopy (Join-Path $src 'config') (Join-Path $dst 'config') /E /NFL /NDL /NJH /NJS /NP | Out-Null
    robocopy (Join-Path $src 'kubejs') (Join-Path $dst 'kubejs') /E /NFL /NDL /NJH /NJS /NP | Out-Null
    Write-Host "[sync] $dst"
  }
}

cmd /c 'git add -A' | Out-Null
cmd /c 'git commit -m "config(witherstorm): enable autoSpawnWitherStorm so a fresh world gets the storm naturally"' | Out-Null
cmd /c 'git log --oneline -1'

try {
  & powershell.exe -NoProfile -ExecutionPolicy Bypass -File (Join-Path $root 'tools\make-update.ps1') `
    -Notes '凋灵风暴改回「新建世界自然生成」：autoSpawnWitherStorm = true（autoSpawnTime 1 分钟），新开世界会在风暴生成平台到点刷出；老存档因为没有该平台结构不会刷，想打架还是用 /mkstorm。' -Upload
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
