param(
  [Parameter(Mandatory = $true)][string]$Key,
  [Parameter(Mandatory = $true)][string]$File,
  [string]$ContentType = 'application/octet-stream',
  [string]$Bucket = 'mc-anime',
  [string]$Endpoint = 'oss-cn-hangzhou.aliyuncs.com'
)
$ErrorActionPreference = 'Stop'
$root = 'C:\Users\belfry\workspaceRE\mc-anime'
$kv = Get-Content (Join-Path $root 'tools\oss-keys.local.ps1') -Raw
$AK = [regex]::Match($kv, "AccessKeyId\s*=\s*['`"]([^'`"]+)['`"]").Groups[1].Value
$SK = [regex]::Match($kv, "AccessKeySecret\s*=\s*['`"]([^'`"]+)['`"]").Groups[1].Value
if (-not $AK -or -not $SK) { throw 'OSS keys missing' }
$abs = if ([System.IO.Path]::IsPathRooted($File)) { $File } else { Join-Path $root $File }
if (-not (Test-Path $abs)) { throw ("file not found: " + $abs) }

function B64hmac([string]$text) {
  $h = New-Object System.Security.Cryptography.HMACSHA1
  $h.Key = [Text.Encoding]::UTF8.GetBytes($SK)
  return [Convert]::ToBase64String($h.ComputeHash([Text.Encoding]::UTF8.GetBytes($text)))
}

$curl = Join-Path $env:SystemRoot 'System32\curl.exe'
$date = [DateTime]::UtcNow.ToString('r')
$res = "/$Bucket/$Key"
$sig = B64hmac ("PUT`n`n$ContentType`n$date`n$res")
$url = "https://$Bucket.$Endpoint/$Key"
$code = & $curl -sS -m 900 -X PUT -T $abs -H "Date: $date" -H "Content-Type: $ContentType" -H "Authorization: OSS ${AK}:$sig" -o NUL -w '%{http_code}' $url
Write-Host ("PUT " + $Key + " -> HTTP " + $code + "  (" + [math]::Round((Get-Item $abs).Length / 1MB, 2) + " MB)")
if ($code -ne '200') { exit 1 }
