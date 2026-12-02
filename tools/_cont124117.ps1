$ErrorActionPreference = 'Continue'
$root = 'C:\Users\belfry\workspaceRE\mc-anime'
Set-Location $root
. (Join-Path $root 'tools\oss-keys.local.ps1')
$build = '20261202.124117'

Write-Host '[A] 上传 OSS 资产（最多 3 次）…'
$ok = $false
for ($i = 1; $i -le 3 -and -not $ok; $i++) {
    Write-Host ("      第 $i 次…")
    & powershell.exe -NoProfile -ExecutionPolicy Bypass -File (Join-Path $root 'tools\oss-upload.ps1') -AccessKeyId $AccessKeyId -AccessKeySecret $AccessKeySecret -Bucket 'mc-anime' -OnlyAssets -SkipModpacks 2>&1 | Select-Object -Last 6
    if ($LASTEXITCODE -eq 0) { $ok = $true } else { Start-Sleep -Seconds 5 }
}
if (-not $ok) { Write-Host '       OSS 资产上传未全部成功（继续后面的整包流程）' }

Write-Host '[B] 写版本号…'
foreach ($p in @(
    (Join-Path $root 'update-build.txt'),
    (Join-Path $root 'game\.minecraft\update-build.txt'),
    (Join-Path $root 'dist\release\payload\update-build.txt')
)) { Set-Content -Path $p -Value $build -Encoding ASCII }
Write-Host ("       update-build.txt = $build")

Write-Host '[C] 重打整包…'
$zip = Join-Path $root 'dist\release\mc-anime-client.zip'
Remove-Item $zip -Force -ErrorAction SilentlyContinue
Push-Location (Join-Path $root 'dist\release\payload')
& tar.exe -a -c -f $zip * 2>&1 | Select-Object -Last 2
Pop-Location
$z = Get-Item $zip
Write-Host ("       {0:N0} B  {1}" -f $z.Length, $z.LastWriteTime)

Write-Host '[D] 分片上传整包到 OSS…'
& powershell.exe -NoProfile -ExecutionPolicy Bypass -File (Join-Path $root 'tools\oss-multipart.ps1') -PartSizeMB 32 -File $zip 2>&1 | Select-Object -Last 15

Write-Host '[E] 校验清单公开访问…'
$curl = Join-Path $env:SystemRoot 'System32\curl.exe'
$code = & $curl -sS -m 20 -o NUL -w '%{http_code}' 'https://mc-anime.oss-cn-hangzhou.aliyuncs.com/mc-anime-update.json' 2>&1
Write-Host ("       清单 HTTP $code")
Write-Host 'CONTDONE'
