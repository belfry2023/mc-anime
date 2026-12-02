Set-Location (Split-Path -Parent $PSScriptRoot)
. (Join-Path $PSScriptRoot 'oss-keys.local.ps1')
& (Join-Path $PSScriptRoot 'oss-upload.ps1') -AccessKeyId $AccessKeyId -AccessKeySecret $AccessKeySecret -Bucket 'mc-anime' -OnlyAssets -SkipModpacks
exit $LASTEXITCODE
