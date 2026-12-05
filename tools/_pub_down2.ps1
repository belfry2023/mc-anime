$ErrorActionPreference = 'Stop'
$root = 'C:\Users\belfry\workspaceRE\mc-anime'
Set-Location $root

# 1) sync kubejs to payloads
$src = Join-Path $root 'game\.minecraft\kubejs'
foreach ($dst in @((Join-Path $root 'dist\release\payload\game\.minecraft\kubejs'),
                   (Join-Path $root 'dist\mc-anime-client\payload\game\.minecraft\kubejs'))) {
  if (Test-Path $dst) {
    robocopy $src $dst /E /NFL /NDL /NJH /NJS /NP | Out-Null
    Write-Host "[sync] $dst"
  }
}

# 2) git commit
cmd /c 'git add -A' | Out-Null
cmd /c 'git commit -m "fix(squad): 女仆判定不再依赖 mkRole，旧女仆自动修复登记；mkdiag 只统计真女仆"' | Out-Null
cmd /c 'git log --oneline -1'

# 3) update package (GitHub; ignore failure)
try {
  & powershell.exe -NoProfile -ExecutionPolicy Bypass -File (Join-Path $root 'tools\make-update.ps1') `
    -Notes '女仆救援修复：识别旧女仆（无 mkRole）并被自动补登记；倒地不再冻结 AI；/mkdiag 只统计真女仆' -Upload
} catch {
  Write-Host "[warn] make-update: $_"
}

# 4) OSS assets
. (Join-Path $root 'tools\oss-keys.local.ps1')
& powershell.exe -NoProfile -ExecutionPolicy Bypass -File (Join-Path $root 'tools\oss-upload.ps1') `
  -AccessKeyId $AccessKeyId -AccessKeySecret $AccessKeySecret -Bucket 'mc-anime' -OnlyAssets -SkipModpacks

# 5) build marker
$all = Get-Content (Join-Path $root 'dist\update\mc-anime-update.json') -Raw -Encoding UTF8 | ConvertFrom-Json
foreach ($f in @((Join-Path $root 'update-build.txt'), (Join-Path $root 'game\.minecraft\update-build.txt'))) {
  [System.IO.File]::WriteAllText($f, $all.build, (New-Object System.Text.UTF8Encoding($false)))
}
Write-Host "[build] $($all.build)"

# 6) push code
& 'C:\Users\belfry\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\python\python.exe' (Join-Path $root 'tools\push_exact.py')
