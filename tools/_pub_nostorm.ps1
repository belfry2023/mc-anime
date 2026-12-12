$ErrorActionPreference = 'Stop'
$root = 'C:\Users\belfry\workspaceRE\mc-anime'
Set-Location $root

Write-Host '[1/6] 同步 payload'
foreach ($pl in @('dist\release\payload', 'dist\mc-anime-client\payload')) {
  if (-not (Test-Path $pl)) { continue }
  $dst = Join-Path $pl 'game\.minecraft\config\witherstormmod-common.toml'
  if (Test-Path $dst) {
    Copy-Item 'game\.minecraft\config\witherstormmod-common.toml' $dst -Force
    Write-Host ("  [sync] " + $pl)
  }
}

Write-Host '[2/6] 提交源码'
cmd /c 'git add -A'
$null = cmd /c 'git commit -m "chore(config): 关闭凋灵风暴自动降临 autoSpawnWitherStorm=false" 2>&1'
cmd /c 'git log --oneline -1'

Write-Host '[3/6] 生成补丁与清单'
$notes = '关闭凋灵风暴自动降临：witherstormmod-common.toml 里 autoSpawnWitherStorm 从 true 改为 false（模组默认本来就是 false，之前是我为了做 /mkstorm 演示打开的）。改完需要重启游戏生效；已经存在世界里的风暴可以用 /mkstorm stop 清掉。手动召唤不受影响：/mkstorm 依然可用。'
& powershell.exe -NoProfile -ExecutionPolicy Bypass -File (Join-Path $root 'tools\make-update.ps1') -Notes $notes

$mfPath = Join-Path $root 'dist\update\mc-anime-update.json'
$mf = Get-Content $mfPath -Raw -Encoding UTF8 | ConvertFrom-Json
Write-Host ('  清单：files=' + $mf.files.Count + ' deleted=' + $mf.deleted.Count + ' build=' + $mf.build)
$hit = $mf.files | Where-Object { $_.path -eq 'game/.minecraft/config/witherstormmod-common.toml' }
if ($hit) { Write-Host ('  + witherstormmod-common.toml  ' + $hit.bytes + ' B') } else { Write-Host '  !! 缺 witherstormmod-common.toml'; exit 1 }

Write-Host '[4/6] 上传 OSS'
. (Join-Path $root 'tools\oss-keys.local.ps1')
& powershell.exe -NoProfile -ExecutionPolicy Bypass -File (Join-Path $root 'tools\oss-upload.ps1') -AccessKeyId $AccessKeyId -AccessKeySecret $AccessKeySecret -Bucket 'mc-anime' -OnlyAssets -SkipModpacks

Write-Host '[5/6] 在线校验'
$r = Invoke-WebRequest -Uri ('https://mc-anime.oss-cn-hangzhou.aliyuncs.com/' + $mf.patch) -Method Head -TimeoutSec 20 -UseBasicParsing
Write-Host ('  ' + $mf.patch + '  HTTP ' + [int]$r.StatusCode + '  bytes=' + $r.Headers['Content-Length'])

Write-Host '[6/6] 写版本号并推送'
foreach ($f in @((Join-Path $root 'update-build.txt'), (Join-Path $root 'game\.minecraft\update-build.txt'))) {
  [System.IO.File]::WriteAllText($f, $mf.build, (New-Object System.Text.UTF8Encoding($false)))
}
cmd /c 'git add -A'
$null = cmd /c ('git commit -m "chore: 版本号 ' + $mf.build + '" 2>&1')
& 'C:\Users\belfry\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\python\python.exe' 'tools\push_exact.py'
Write-Host ('BUILD=' + $mf.build)
