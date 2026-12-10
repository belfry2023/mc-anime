$ErrorActionPreference = 'Stop'
$root = 'C:\Users\belfry\workspaceRE\mc-anime'
Set-Location $root

$src = Join-Path $root 'game\.minecraft\kubejs'
foreach ($dst in @((Join-Path $root 'dist\release\payload\game\.minecraft\kubejs'),
                   (Join-Path $root 'dist\mc-anime-client\payload\game\.minecraft\kubejs'))) {
  if (Test-Path $dst) {
    robocopy $src $dst /E /NFL /NDL /NJH /NJS /NP | Out-Null
  }
}

cmd /c 'git add -A' | Out-Null
cmd /c 'git commit -m "fix(updater): support manifest.deleted with wildcards; drop obsolete JennySP mod on update"' | Out-Null
cmd /c 'git log --oneline -1'

$del = 'game/.minecraft/mods/JennySP-forge-1.20.1-2.7.4.jar;game/.minecraft/mods/*JennySP*.jar;game/.minecraft/mods/*jenny*.jar'

try {
  & powershell.exe -NoProfile -ExecutionPolicy Bypass -File (Join-Path $root 'tools\make-update.ps1') `
    -Notes '联机修复：自动清理旧版残留的珍妮(JennySP)模组，解决「服务器缺少以下模组 / mismatched mod channel list」无法进服的问题。' `
    -ExtraDelete $del -Upload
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
Write-Host "[deleted] $((@($all.deleted) -join ' | '))"

& 'C:\Users\belfry\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\python\python.exe' (Join-Path $root 'tools\push_exact.py')
