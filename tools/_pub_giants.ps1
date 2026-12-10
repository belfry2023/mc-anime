$ErrorActionPreference = 'Stop'
$root = 'C:\Users\belfry\workspaceRE\mc-anime'
Set-Location $root

# 1) 同步 kubejs 到 payload（增量补丁与整包都读 payload）
$src = Join-Path $root 'game\.minecraft\kubejs'
foreach ($dst in @((Join-Path $root 'dist\release\payload\game\.minecraft\kubejs'),
                   (Join-Path $root 'dist\mc-anime-client\payload\game\.minecraft\kubejs'))) {
  if (Test-Path $dst) {
    robocopy $src $dst /E /NFL /NDL /NJH /NJS /NP | Out-Null
    Write-Host "[sync] $dst"
  }
}

# 2) 提交
cmd /c 'git add -A' | Out-Null
cmd /c 'git commit -m "fix(storm): select the wither storm by entity type instead of a tag (summon Tags never applied), keep bossbar/health sync working"' | Out-Null
cmd /c 'git log --oneline -1'

# 3) 生成并上传增量补丁（GitHub）
try {
  & powershell.exe -NoProfile -ExecutionPolicy Bypass -File (Join-Path $root 'tools\make-update.ps1') `
    -Notes '修好 /mkstorm：凋灵风暴改为按实体类型判定（summon 的 Tags 在这个实体上不生效，导致召唤成功后仍报“没有生效”），血条与血量同步恢复正常；/mkstorm status 新增诊断行。' -Upload
} catch {
  Write-Host "[warn] make-update: $_"
}

# 4) 上传到阿里云 OSS（启动器优先走 OSS）
. (Join-Path $root 'tools\oss-keys.local.ps1')
& powershell.exe -NoProfile -ExecutionPolicy Bypass -File (Join-Path $root 'tools\oss-upload.ps1') `
  -AccessKeyId $AccessKeyId -AccessKeySecret $AccessKeySecret -Bucket 'mc-anime' -OnlyAssets -SkipModpacks

# 5) 本机标记为最新版本
$all = Get-Content (Join-Path $root 'dist\update\mc-anime-update.json') -Raw -Encoding UTF8 | ConvertFrom-Json
foreach ($f in @((Join-Path $root 'update-build.txt'), (Join-Path $root 'game\.minecraft\update-build.txt'))) {
  [System.IO.File]::WriteAllText($f, $all.build, (New-Object System.Text.UTF8Encoding($false)))
}
Write-Host "[build] $($all.build)"
Write-Host "[patch] $($all.patch)  bytes=$($all.patch_bytes)"

# 6) 推送提交（GitHub 直连 443 常被拦，走 API）
& 'C:\Users\belfry\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\python\python.exe' (Join-Path $root 'tools\push_exact.py')
