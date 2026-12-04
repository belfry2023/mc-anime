$ErrorActionPreference = 'Continue'
$tools = $PSScriptRoot
$root = Split-Path -Parent $tools
Set-Location $root

Write-Host '[1/5] 同步配置到 payload'
foreach ($pl in @('dist\release\payload', 'dist\mc-anime-client\payload')) {
  $dst = Join-Path $pl 'game\.minecraft\config\touhou_little_maid-common.toml'
  if (Test-Path (Split-Path -Parent $dst)) { Copy-Item 'game\.minecraft\config\touhou_little_maid-common.toml' $dst -Force }
}
Write-Host '  OK'

Write-Host '[2/5] 提交'
cmd /c 'git add -A'
cmd /c 'git commit -m "tune(tlm): 关闭女仆聊天气泡、说话频率 100->10，保留无敌粒子"'

Write-Host '[3/5] 生成补丁与清单'
& powershell.exe -NoProfile -ExecutionPolicy Bypass -File (Join-Path $tools 'make-update.ps1') -Notes '女仆表现微调：关闭头顶聊天气泡、说话频率 100→10（更安静），无敌粒子保持开启。画质、战斗特效、热成像等其余高质量项不变。'

$mfPath = Join-Path $root 'dist\update\mc-anime-update.json'
$mf = Get-Content $mfPath -Raw -Encoding UTF8 | ConvertFrom-Json
$extra = @('game/.minecraft/mods/JennySP-forge-1.20.1-2.7.4.jar', 'game/.minecraft/tlm_custom_pack/mc-anime-jenny.zip')
$mc = Get-Content $mfPath -Raw -Encoding UTF8 | ConvertFrom-Json
$del = New-Object System.Collections.Generic.List[string]
foreach ($d in @($mc.deleted)) { if ($d) { $del.Add([string]$d) } }
foreach ($e in $extra) { if (-not $del.Contains($e)) { $del.Add($e) } }
$mc | Add-Member -NotePropertyName deleted -NotePropertyValue @($del) -Force
$json = $mc | ConvertTo-Json -Depth 8
[System.IO.File]::WriteAllText($mfPath, $json, (New-Object System.Text.UTF8Encoding($false)))
Write-Host ('  清单 OK：files=' + @($mc.files).Count + ' deleted=' + @($del).Count)

Write-Host '[4/5] 上传'
. (Join-Path $tools 'oss-keys.local.ps1')
& powershell.exe -NoProfile -ExecutionPolicy Bypass -File (Join-Path $tools 'oss-upload.ps1') -AccessKeyId $AccessKeyId -AccessKeySecret $AccessKeySecret -Bucket 'mc-anime' -OnlyAssets -SkipModpacks

Write-Host '[5/5] 版本号 + 推送'
$build = $mc.build
Set-Content -Path (Join-Path $root 'update-build.txt') -Value $build -Encoding ASCII -NoNewline
Set-Content -Path (Join-Path $root 'game\.minecraft\update-build.txt') -Value $build -Encoding ASCII -NoNewline
Write-Host ('      build = ' + $build)
cmd /c 'git add -A'
cmd /c ('git commit -m "chore: 版本号 ' + $build + '"')
& 'C:\Users\belfry\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\python\python.exe' 'tools\push_exact.py'
Write-Host 'DONE'
