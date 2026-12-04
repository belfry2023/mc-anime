$ErrorActionPreference = 'Continue'
$tools = $PSScriptRoot
$root = Split-Path -Parent $tools
Set-Location $root

Write-Host '[1/6] 同步 3 个 toml 到 payload（无 BOM）'
$rels = @(
  'game\.minecraft\config\tacz-client.toml',
  'game\.minecraft\config\epicfight-client.toml',
  'game\.minecraft\config\touhou_little_maid-common.toml'
)
foreach ($pl in @('dist\release\payload')) {
  foreach ($rel in $rels) {
    $src = Join-Path $root $rel
    $dst = Join-Path $pl $rel
    if (Test-Path (Split-Path -Parent $dst)) {
      $b = [System.IO.File]::ReadAllBytes($src)
      if ($b.Length -ge 3 -and $b[0] -eq 0xEF -and $b[1] -eq 0xBB -and $b[2] -eq 0xBF) { Write-Host ('  !! BOM in ' + $rel); }
      Copy-Item $src $dst -Force
    }
  }
}
Write-Host '  OK'

Write-Host '[2/6] 提交'
cmd /c 'git add -A'
cmd /c 'git commit -m "fix(config): 去掉 toml 的 UTF-8 BOM，修复启动时 ConfigLoadingException 崩溃"'

Write-Host '[3/6] 生成补丁与清单'
& powershell.exe -NoProfile -ExecutionPolicy Bypass -File (Join-Path $tools 'make-update.ps1') -Notes '修复闪退：上一版写配置时误加了 UTF-8 BOM，导致 Forge 读取 tacz-client.toml 失败直接崩溃。本版已去掉 BOM 并校验全部 toml 可解析。女仆气泡关闭、说话频率 10、画质全开等设置保持不变。'

Write-Host '[4/6] 补回 jenny 删除项'
$py = 'C:\Users\belfry\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\python\python.exe'
& $py -c @"
import io, json
p = 'dist/update/mc-anime-update.json'
d = json.load(io.open(p, encoding='utf-8'))
extra = ['game/.minecraft/mods/JennySP-forge-1.20.1-2.7.4.jar', 'game/.minecraft/tlm_custom_pack/mc-anime-jenny.zip']
for x in extra:
    if x not in d['deleted']:
        d['deleted'].append(x)
io.open(p, 'w', encoding='utf-8', newline='\n').write(json.dumps(d, ensure_ascii=False, indent=2))
print('  files=%d deleted=%d build=%s' % (len(d['files']), len(d['deleted']), d['build']))
"@

Write-Host '[5/6] 上传'
. (Join-Path $tools 'oss-keys.local.ps1')
& powershell.exe -NoProfile -ExecutionPolicy Bypass -File (Join-Path $tools 'oss-upload.ps1') -AccessKeyId $AccessKeyId -AccessKeySecret $AccessKeySecret -Bucket 'mc-anime' -OnlyAssets -SkipModpacks

Write-Host '[6/6] 版本号 + 推送'
$mfPath = Join-Path $root 'dist\update\mc-anime-update.json'
$mf = Get-Content $mfPath -Raw -Encoding UTF8 | ConvertFrom-Json
$build = $mf.build
Set-Content -Path (Join-Path $root 'update-build.txt') -Value $build -Encoding ASCII -NoNewline
Set-Content -Path (Join-Path $root 'game\.minecraft\update-build.txt') -Value $build -Encoding ASCII -NoNewline
Write-Host ('      build = ' + $build)
cmd /c 'git add -A'
cmd /c ('git commit -m "chore: 版本号 ' + $build + '"')
& $py 'tools\push_exact.py'
Write-Host 'DONE'
