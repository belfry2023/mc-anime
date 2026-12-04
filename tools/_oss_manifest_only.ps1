$ErrorActionPreference = 'Continue'
. (Join-Path $PSScriptRoot 'oss-keys.local.ps1')
& powershell.exe -NoProfile -ExecutionPolicy Bypass -File (Join-Path $PSScriptRoot 'oss-upload.ps1') -AccessKeyId $AccessKeyId -AccessKeySecret $AccessKeySecret -Bucket 'mc-anime' -OnlyAssets -SkipModpacks
