$ErrorActionPreference = 'Continue'
$root = 'C:\Users\belfry\workspaceRE\mc-anime'
Set-Location $root
$zip = Join-Path $root 'dist\release\mc-anime-client.zip'
Write-Host "[1/3] 重打整包…"
Remove-Item $zip -Force -ErrorAction SilentlyContinue
Push-Location (Join-Path $root 'dist\release\payload')
& "$env:SystemRoot\System32\tar.exe" -a -c -f $zip *
Pop-Location
$z = Get-Item $zip
Write-Host ("      {0:N0} B" -f $z.Length)
Write-Host "[2/3] 分片上传 OSS…"
& powershell.exe -NoProfile -ExecutionPolicy Bypass -File (Join-Path $root 'tools\oss-multipart.ps1') -PartSizeMB 32 -File $zip
Write-Host "[3/3] 硬链接到 全新电脑安装包…"
$target = Join-Path $root 'dist\全新电脑安装包\mc-anime-client.zip'
Remove-Item $target -Force -ErrorAction SilentlyContinue
New-Item -ItemType HardLink -Path $target -Target $zip | Out-Null
Write-Host 'REPACK-DONE'