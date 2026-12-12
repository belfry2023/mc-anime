$ErrorActionPreference = 'Stop'
$root = 'C:\Users\belfry\workspaceRE\mc-anime'
Set-Location $root

Write-Host '[1/6] 同步 payload'
foreach ($pl in @('dist\release\payload', 'dist\mc-anime-client\payload')) {
  if (-not (Test-Path $pl)) { continue }
  Copy-Item 'game\.minecraft\kubejs\server_scripts\maid_wom_guard.js' (Join-Path $pl 'game\.minecraft\kubejs\server_scripts\maid_wom_guard.js') -Force
  Write-Host ("  [sync] " + $pl)
}

Write-Host '[2/6] 提交源码'
cmd /c 'git add -A'
$null = cmd /c 'git commit -m "fix(kubejs): 女仆 WoM 守卫不再把槽位字符串传给 setItemSlot（修 15:16/15:21 崩存档）" 2>&1'
cmd /c 'git log --oneline -1'

Write-Host '[3/6] 生成补丁与清单'
$notes = '紧急修复：15:16 与 15:21 两次「卡退 / Ticking entity」崩溃的根因已定位——女仆 WoM 守卫在清空槽位时把 "main_hand" 这样的字符串传给 setItemSlot，Rhino 会强转成 EquipmentSlot 枚举并抛 IllegalArgumentException（main_hand 不是合法枚举），异常翻出事件总线直接崩存档。现在改为只传 EquipmentSlot 对象（event.getSlot() / EquipmentSlot.MAINHAND），并加了更稳的清空回退。装了这个补丁就不会再因为女仆身上出现 WoM 物品而崩。'
& powershell.exe -NoProfile -ExecutionPolicy Bypass -File (Join-Path $root 'tools\make-update.ps1') -Notes $notes

$mfPath = Join-Path $root 'dist\update\mc-anime-update.json'
$mf = Get-Content $mfPath -Raw -Encoding UTF8 | ConvertFrom-Json
Write-Host ('  清单：files=' + $mf.files.Count + ' deleted=' + $mf.deleted.Count + ' build=' + $mf.build)
$hit = $mf.files | Where-Object { $_.path -eq 'game/.minecraft/kubejs/server_scripts/maid_wom_guard.js' }
if ($hit) { Write-Host ('  + maid_wom_guard.js  ' + $hit.bytes + ' B') } else { Write-Host '  !! 缺 maid_wom_guard.js'; exit 1 }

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

Write-Host '=== 最终 build ==='
Write-Host (Get-Content (Join-Path $root 'dist\update\mc-anime-update.json') -Raw -Encoding UTF8 | ConvertFrom-Json).build
