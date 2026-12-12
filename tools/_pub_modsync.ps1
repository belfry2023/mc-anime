$ErrorActionPreference = 'Stop'
$root = 'C:\Users\belfry\workspaceRE\mc-anime'
Set-Location $root

Write-Host '[1/6] 同步 payload'
foreach ($pl in @('dist\release\payload', 'dist\mc-anime-client\payload')) {
  if (-not (Test-Path $pl)) { continue }
  Copy-Item 'launch-game.ps1' (Join-Path $pl 'launch-game.ps1') -Force
  Copy-Item 'game\.minecraft\modlist.json' (Join-Path $pl 'game\.minecraft\modlist.json') -Force
  Write-Host ("  [sync] " + $pl)
}

Write-Host '[2/6] 提交源码'
cmd /c 'git add -A'
$null = cmd /c 'git commit -m "feat(launcher): 启动自检按 modlist.json 清理已移除的残留模组" 2>&1'
cmd /c 'git log --oneline -1'

Write-Host '[3/6] 生成补丁与清单'
$notes = '启动自检：新增 game\.minecraft\modlist.json（当前整合包的规范模组清单）。启动器每次启动都会对照它，把「已从整合包移除」的残留 jar 移到 mods\_obsolete 文件夹（不删除、可回退）。因此更新后的客户端不会再带着旧模组启动——包括之前移除的血浴/珍妮/WoM 相关包；旧手动塞进去的模组也会被清到 _obsolete。'
& powershell.exe -NoProfile -ExecutionPolicy Bypass -File (Join-Path $root 'tools\make-update.ps1') -Notes $notes

$mfPath = Join-Path $root 'dist\update\mc-anime-update.json'
$mf = Get-Content $mfPath -Raw -Encoding UTF8 | ConvertFrom-Json
Write-Host ('  清单：files=' + $mf.files.Count + ' deleted=' + $mf.deleted.Count + ' build=' + $mf.build)
foreach ($want in @('launch-game.ps1', 'game/.minecraft/modlist.json')) {
  $hit = $mf.files | Where-Object { $_.path -eq $want }
  if ($hit) { Write-Host ('  + ' + $want + '  ' + $hit.bytes + ' B') } else { Write-Host ('  !! 缺 ' + $want) }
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