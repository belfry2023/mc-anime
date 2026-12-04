$ErrorActionPreference = 'Continue'
$tools = $PSScriptRoot
$root = Split-Path -Parent $tools
Set-Location $root
$py = 'C:\Users\belfry\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\python\python.exe'

Write-Host '[1/6] 语法检查'
& 'C:\nvm4w\nodejs\node.exe' --check 'game\.minecraft\kubejs\server_scripts\squad_combo.js'
& 'C:\nvm4w\nodejs\node.exe' --check 'game\.minecraft\kubejs\startup_scripts\squad_combo_events.js'
if ($LASTEXITCODE -ne 0) { Write-Host '  !! 语法错误，中止'; exit 1 }
Write-Host '  OK'

Write-Host '[2/6] 同步 kubejs 到 payload'
foreach ($pl in @('dist\release\payload\game\.minecraft\kubejs')) {
  if (Test-Path $pl) {
    robocopy 'game\.minecraft\kubejs\server_scripts' (Join-Path $pl 'server_scripts') /E /NFL /NDL /NJH /NJS /NP | Out-Null
    robocopy 'game\.minecraft\kubejs\startup_scripts' (Join-Path $pl 'startup_scripts') /E /NFL /NDL /NJH /NJS /NP | Out-Null
    robocopy 'game\.minecraft\kubejs\client_scripts' (Join-Path $pl 'client_scripts') /E /NFL /NDL /NJH /NJS /NP | Out-Null
  }
}
Write-Host '  OK'

Write-Host '[3/6] 提交'
cmd /c 'git add -A'
cmd /c 'git commit -m "fix(squad): 女仆致命伤直接转倒地（不依赖 death 事件被取消）+ Shift 救援兼容 isCrouching + 事件桥改纯 ASCII"'

Write-Host '[4/6] 生成补丁与清单'
& powershell.exe -NoProfile -ExecutionPolicy Bypass -File (Join-Path $tools 'make-update.ps1') -Notes '女仆救援修复：以前倒地靠取消死亡事件，但事件桥文件被写坏（整行被注释）→ 钩子从未注册，女仆直接死亡、Shift 救不起来。本版把致命伤害直接拦下转成倒地状态，Shift（或跪姿）靠近 6 格即可救起，30 秒未救自行苏醒。'

Write-Host '[5/6] 补 jenny 删除项 + 上传'
& $py -c "import io,json;p='dist/update/mc-anime-update.json';d=json.load(io.open(p,encoding='utf-8'));
extra=['game/.minecraft/mods/JennySP-forge-1.20.1-2.7.4.jar','game/.minecraft/tlm_custom_pack/mc-anime-jenny.zip']
[ d['deleted'].append(x) for x in extra if x not in d['deleted'] ]
io.open(p,'w',encoding='utf-8',newline='\n').write(json.dumps(d,ensure_ascii=False,indent=2))
print('  files=%d deleted=%d build=%s' % (len(d['files']),len(d['deleted']),d['build']))"
Copy-Item 'tools\oss-keys.local.ps1' 'tools\_keys_tmp.ps1' -Force
$kv = Get-Content 'tools\oss-keys.local.ps1' -Raw
$ak = ([regex]'AccessKeyId\s*=\s*[''"]([^''"]+)').Match($kv).Groups[1].Value
$sk = ([regex]'AccessKeySecret\s*=\s*[''"]([^''"]+)').Match($kv).Groups[1].Value
& powershell.exe -NoProfile -ExecutionPolicy Bypass -File (Join-Path $tools 'oss-upload.ps1') -AccessKeyId $ak -AccessKeySecret $sk -Bucket 'mc-anime' -OnlyAssets -SkipModpacks

Write-Host '[6/6] 版本号 + 推送'
$mf = Get-Content 'dist\update\mc-anime-update.json' -Raw -Encoding UTF8 | ConvertFrom-Json
$build = $mf.build
Set-Content -Path 'update-build.txt' -Value $build -Encoding ASCII -NoNewline
Set-Content -Path 'game\.minecraft\update-build.txt' -Value $build -Encoding ASCII -NoNewline
Write-Host ('      build = ' + $build)
cmd /c 'git add -A'
cmd /c ('git commit -m "chore: 版本号 ' + $build + '"')
& $py 'tools\push_exact.py'
Write-Host 'DONE'
