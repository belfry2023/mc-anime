$ErrorActionPreference = 'Stop'
$root = 'C:\Users\belfry\workspaceRE\mc-anime'
Set-Location $root
$py = 'C:\Users\belfry\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\python\python.exe'
$mpVer = '20261209.3'

# 1) 同步 payload（mods / configs）
$srcMods = Join-Path $root 'game\.minecraft\mods'
foreach ($dst in @((Join-Path $root 'dist\release\payload\game\.minecraft'),
                   (Join-Path $root 'dist\mc-anime-client\payload\game\.minecraft'))) {
  if (-not (Test-Path $dst)) { continue }
  New-Item -ItemType Directory -Force (Join-Path $dst 'mods') | Out-Null
  New-Item -ItemType Directory -Force (Join-Path $dst 'config') | Out-Null
  foreach ($j in @('alexscaves-2.0.2.jar', 'citadel-2.6.3-1.20.1.jar')) {
    Copy-Item (Join-Path $srcMods $j) (Join-Path $dst 'mods') -Force
  }
  foreach ($c in @('alexscaves-client.toml', 'alexscaves-general.toml', 'citadel-common.toml')) {
    $s = Join-Path $root ('game\.minecraft\config\' + $c)
    if (Test-Path $s) { Copy-Item $s (Join-Path $dst 'config') -Force }
  }
}

# 2) 编译器服也要这两个 mod（世界生成/怪物是服务端内容）
$srvMods = Join-Path $root 'dist\mc-anime-server\mods'
if (Test-Path $srvMods) {
  foreach ($j in @('alexscaves-2.0.2.jar', 'citadel-2.6.3-1.20.1.jar')) {
    Copy-Item (Join-Path $srcMods $j) $srvMods -Force
  }
}

# 3) 打内容包
$files = 'game/.minecraft/mods/alexscaves-2.0.2.jar,game/.minecraft/mods/citadel-2.6.3-1.20.1.jar'
foreach ($c in @('alexscaves-client.toml', 'alexscaves-general.toml', 'citadel-common.toml')) {
  if (Test-Path (Join-Path $root ('game\.minecraft\config\' + $c))) { $files = $files + ',game/.minecraft/config/' + $c }
}
& powershell.exe -NoProfile -ExecutionPolicy Bypass -File (Join-Path $root 'tools\make-modpack.ps1') `
  -Id caves -Title "克苏鲁巨物末世包（Alex's Caves + Citadel）" -Version $mpVer `
  -Notes "Alex's Caves：新增六大地底生态（含克苏鲁味「深渊裂谷」海底巨怪），以及哥斯拉式巨兽 Tremorzilla；需 Citadel 前置。新生态只在未生成过的区块出现。" `
  -Files $files

# 4) 提交 + 生成补丁/manifest（无删除项，仅版本推进与说明）
cmd /c 'git add -A' | Out-Null
cmd /c ('git commit -m "feat(caves): add Alex''s Caves + Citadel (modpack caves ' + $mpVer + ')"') | Out-Null
cmd /c 'git log --oneline -1'
& powershell.exe -NoProfile -ExecutionPolicy Bypass -File (Join-Path $root 'tools\make-update.ps1') `
  -Notes "新增克苏鲁巨物末世内容包：Alex's Caves + Citadel（深渊裂谷巨怪、巨兽 Tremorzilla 等），客户端启动时会自动下载约 75MB 内容包。"

& $py (Join-Path $root 'tools\_modpack_manifest.py') $mpVer 'caves'

# 5) 上传内容包 zip + 补丁/清单
$mpZip = Get-ChildItem (Join-Path $root 'dist\modpacks') -Filter ('mc-anime-modpack-caves-' + $mpVer + '.zip') | Select-Object -First 1
if (-not $mpZip) { throw 'caves modpack zip missing' }
& powershell.exe -NoProfile -ExecutionPolicy Bypass -File (Join-Path $root 'tools\_oss_put.ps1') -Key $mpZip.Name -File $mpZip.FullName -ContentType 'application/zip'
. (Join-Path $root 'tools\oss-keys.local.ps1')
& powershell.exe -NoProfile -ExecutionPolicy Bypass -File (Join-Path $root 'tools\oss-upload.ps1') `
  -AccessKeyId $AccessKeyId -AccessKeySecret $AccessKeySecret -Bucket 'mc-anime' -OnlyAssets -SkipModpacks

$all = Get-Content (Join-Path $root 'dist\update\mc-anime-update.json') -Raw -Encoding UTF8 | ConvertFrom-Json
foreach ($f in @((Join-Path $root 'update-build.txt'), (Join-Path $root 'game\.minecraft\update-build.txt'))) {
  [System.IO.File]::WriteAllText($f, $all.build, (New-Object System.Text.UTF8Encoding($false)))
}
Write-Host "[build] $($all.build)  [patch] $($all.patch) $($all.patch_bytes) bytes"
Write-Host ("[modpacks] " + ((@($all.modpacks) | ForEach-Object { $_.id + '@' + $_.version }) -join ', '))
