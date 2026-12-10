$ErrorActionPreference = 'Stop'
$root = 'C:\Users\belfry\workspaceRE\mc-anime'
Set-Location $root

$py = 'C:\Users\belfry\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\python\python.exe'

# 1) 同步 kubejs 到两个 payload
$src = Join-Path $root 'game\.minecraft\kubejs'
foreach ($dst in @((Join-Path $root 'dist\release\payload\game\.minecraft\kubejs'),
                   (Join-Path $root 'dist\mc-anime-client\payload\game\.minecraft\kubejs'))) {
  if (Test-Path $dst) { robocopy $src $dst /E /NFL /NDL /NJH /NJS /NP | Out-Null }
}

# 2) 提交
cmd /c 'git add -A' | Out-Null
cmd /c 'git commit -m "fix(graphics): drop KILLAZ BLOODBATH (freezes game); modpack graphics 20261209.2"' | Out-Null
cmd /c 'git log --oneline -1'

# 3) 生成补丁 + manifest（删除清单含血浴 jar）
$del = 'game/.minecraft/mods/killaz_bloodbath-1.1.0.jar;game/.minecraft/mods/*bloodbath*.jar;game/.minecraft/mods/*KILLAZ*.jar'
& powershell.exe -NoProfile -ExecutionPolicy Bypass -File (Join-Path $root 'tools\make-update.ps1') `
  -Notes '移除会导致卡死的击杀特效模组（KILLAZ BLOODBATH）；光影与性能优化保持（Oculus/Embeddium/ModernFix/FerriteCore/EntityCulling）。' `
  -ExtraDelete $del

# 4) 把 graphics 内容包写进 manifest
& $py (Join-Path $root 'tools\_modpack_manifest.py')

# 5) 上传：先内容包，再补丁/清单
$mpZip = Get-ChildItem (Join-Path $root 'dist\modpacks') -Filter 'mc-anime-modpack-graphics-20261209.2.zip' | Select-Object -First 1
& powershell.exe -NoProfile -ExecutionPolicy Bypass -File (Join-Path $root 'tools\_oss_put.ps1') -Key $mpZip.Name -File $mpZip.FullName -ContentType 'application/zip'

. (Join-Path $root 'tools\oss-keys.local.ps1')
& powershell.exe -NoProfile -ExecutionPolicy Bypass -File (Join-Path $root 'tools\oss-upload.ps1') `
  -AccessKeyId $AccessKeyId -AccessKeySecret $AccessKeySecret -Bucket 'mc-anime' -OnlyAssets -SkipModpacks

# 6) 本地版本号跟上
$all = Get-Content (Join-Path $root 'dist\update\mc-anime-update.json') -Raw -Encoding UTF8 | ConvertFrom-Json
foreach ($f in @((Join-Path $root 'update-build.txt'), (Join-Path $root 'game\.minecraft\update-build.txt'))) {
  [System.IO.File]::WriteAllText($f, $all.build, (New-Object System.Text.UTF8Encoding($false)))
}
Write-Host "[build] $($all.build)  [patch] $($all.patch) $($all.patch_bytes) bytes"
Write-Host ("[deleted] " + ((@($all.deleted)) -join ' | '))
