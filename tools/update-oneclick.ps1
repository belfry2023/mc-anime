$ErrorActionPreference = 'Stop'
$root = 'C:\Users\belfry\workspaceRE\mc-anime'
Set-Location $root

# 1. 计算整包 sha256
$zip = Join-Path $root 'dist\release\mc-anime-client.zip'
if (-not (Test-Path $zip)) { throw "找不到 $zip" }
$z = Get-Item $zip
Write-Host ("整包：{0:N0} B" -f $z.Length)
$sha = (Get-FileHash $zip -Algorithm SHA256).Hash
Write-Host ("sha256 = $sha")

# 2. 更新 install.ps1 里写死的 ExpectedSha256（保留 UTF-8 BOM）
$installer = Join-Path $root 'tools\oneclick\install.ps1'
$txt = [System.IO.File]::ReadAllText($installer, [System.Text.Encoding]::UTF8)
$newTxt = [regex]::Replace($txt, "\`$ExpectedSha256\s*=\s*'[0-9A-Fa-f]*'", "`$ExpectedSha256 = '$sha'")
if ($newTxt -eq $txt) {
    if ($txt -match "\`$ExpectedSha256\s*=\s*'$sha'") {
        Write-Host '       ExpectedSha256 已是最新，无需修改'
    } else {
        throw '在 install.ps1 里没找到 ExpectedSha256 参数'
    }
} else {
    [System.IO.File]::WriteAllText($installer, $newTxt, (New-Object System.Text.UTF8Encoding($true)))
    Write-Host '       已更新 install.ps1 的 ExpectedSha256'
}
$tok = $null; $err = $null
$null = [System.Management.Automation.Language.Parser]::ParseFile($installer, [ref]$tok, [ref]$err)
if ($err.Count -gt 0) { throw ('install.ps1 解析失败：' + $err[0].Message) }
Write-Host '       install.ps1 解析 OK'

# 3. 上传 install.ps1 / oneclick.bat 到 OSS
$kv = Get-Content (Join-Path $root 'tools\oss-keys.local.ps1') -Raw
$AK = [regex]::Match($kv, "AccessKeyId\s*=\s*['`"]([^'`"]+)['`"]").Groups[1].Value
$SK = [regex]::Match($kv, "AccessKeySecret\s*=\s*['`"]([^'`"]+)['`"]").Groups[1].Value
$curl = Join-Path $env:SystemRoot 'System32\curl.exe'
$bucket = 'mc-anime'; $endpoint = 'oss-cn-hangzhou.aliyuncs.com'

function Put-Oss([string]$file, [string]$key) {
    $date = [DateTime]::UtcNow.ToString('r')
    $ct = 'application/octet-stream'
    $h = New-Object System.Security.Cryptography.HMACSHA1
    $h.Key = [Text.Encoding]::UTF8.GetBytes($SK)
    $res = "/$bucket/$key"
    $sig = [Convert]::ToBase64String($h.ComputeHash([Text.Encoding]::UTF8.GetBytes("PUT`n`n$ct`n$date`n$res")))
    $code = & $curl -sS -m 300 -X PUT -H "Date: $date" -H "Content-Type: $ct" -H "Authorization: OSS ${AK}:$sig" --upload-file $file -o NUL -w '%{http_code}' "https://$bucket.$endpoint/$key"
    Write-Host ("       {0} -> HTTP {1} ({2:N0} B)" -f $key, $code, (Get-Item $file).Length)
    if ("$code" -notin @('200', '201')) { throw "上传 $key 失败 HTTP $code" }
}

Put-Oss $installer 'install.ps1'
$shaFile = Join-Path $env:TEMP 'client-zip.sha256'
[System.IO.File]::WriteAllText($shaFile, $sha, (New-Object System.Text.UTF8Encoding($false)))
Put-Oss $shaFile 'client-zip.sha256'
$batSrc = Join-Path $root 'tools\oneclick\一键安装.bat'
if (-not (Test-Path $batSrc)) { $batSrc = Join-Path $root 'tools\oneclick\oneclick.bat' }
if (Test-Path $batSrc) { Put-Oss $batSrc 'oneclick.bat' }

# 4. 校验 OSS 上的 install.ps1 里是新 sha
$remote = (& $curl -sS -m 30 "https://$bucket.$endpoint/install.ps1?t=$([DateTime]::UtcNow.Ticks)") -join "`n"
if ($remote -match [regex]::Escape($sha)) {
    Write-Host '       远端 install.ps1 已包含新 sha ✓'
} else {
    Write-Host '       [警告] 远端 install.ps1 里没读到新 sha（可能 CDN 缓存），稍后再验' -ForegroundColor Yellow
}

# 5. 校验 OSS 上整包大小
$head = & $curl -sS -I -m 60 "https://$bucket.$endpoint/mc-anime-client.zip" 2>&1
$len = ($head | Select-String '^Content-Length:') -replace '\D', ''
Write-Host ("       OSS 整包 {0} B / 本地 {1} B → {2}" -f $len, $z.Length, $(if ("$len" -eq [string]$z.Length) { 'MATCH ✓' } else { '还不一致（上传未完成）' }))
Write-Host 'ONECLICK-DONE'
