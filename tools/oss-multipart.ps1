param(
    [string]$Bucket = 'mc-anime',
    [string]$Endpoint = 'oss-cn-hangzhou.aliyuncs.com',
    [string]$Key = 'mc-anime-client.zip',
    [string]$File = '',
    [int]$PartSizeMB = 32,
    [string]$AccessKeyId = '',
    [string]$AccessKeySecret = ''
)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
if (-not $File) { $File = Join-Path $root 'dist\release\mc-anime-client.zip' }
if (-not (Test-Path $File)) { throw "文件不存在：$File" }

if (-not $AccessKeyId) {
    $kf = Join-Path $PSScriptRoot 'oss-keys.local.ps1'
    if (Test-Path $kf) { . $kf }
    if (-not $AccessKeyId) { $AccessKeyId = $env:OSS_ACCESS_KEY_ID }
    if (-not $AccessKeySecret) { $AccessKeySecret = $env:OSS_ACCESS_KEY_SECRET }
}
if (-not $AccessKeyId) { throw '缺少 AccessKeyId' }

$curl = Join-Path $env:SystemRoot 'System32\curl.exe'
$tmp = Join-Path $root ('dist\_mp_' + [Guid]::NewGuid().ToString('N').Substring(0, 8))
New-Item -ItemType Directory -Path $tmp -Force | Out-Null

function Sign([string]$verb, [string]$ct, [string]$date, [string]$resource) {
    $s = $verb + "`n" + "`n" + $ct + "`n" + $date + "`n" + $resource
    $h = New-Object System.Security.Cryptography.HMACSHA1
    $h.Key = [Text.Encoding]::UTF8.GetBytes($AccessKeySecret)
    return [Convert]::ToBase64String($h.ComputeHash([Text.Encoding]::UTF8.GetBytes($s)))
}

function Invoke-Oss([string]$verb, [string]$url, [string]$resource, [string]$ct, [string]$bodyFile, [string]$outFile) {
    $date = [DateTime]::UtcNow.ToString('r')
    $sig = Sign $verb $ct $date $resource
    $cargs = @('-sS', '-m', '1800', '-X', $verb, '-H', "Date: $date", '-H', "Authorization: OSS ${AccessKeyId}:$sig", '-D', "$outFile.h", '-o', $outFile, '-w', '%{http_code}')
    if ($ct) { $cargs += @('-H', "Content-Type: $ct") }
    if ($bodyFile) { $cargs += @('--upload-file', $bodyFile) }
    $cargs += $url
    if (-not $bodyFile) { $cargs += @('-H', 'Content-Length: 0') }
    $code = & $curl @cargs 2>&1
    $code = ($code | Select-Object -Last 1)
    if ($code -notmatch '^\d{3}$') { throw "curl 异常（$verb $resource）：$code" }
    return [int]$code
}

function Get-HeaderValue([string]$headFile, [string]$name) {
    if (-not (Test-Path $headFile)) { return '' }
    $line = Get-Content $headFile -Encoding UTF8 | Where-Object { $_ -match ('^' + [regex]::Escape($name) + ':') } | Select-Object -Last 1
    if (-not $line) { return '' }
    return ($line -replace ('^' + [regex]::Escape($name) + ':\s*'), '').Trim().Trim('"')
}

$size = (Get-Item $File).Length
$partSize = [int64]$PartSizeMB * 1MB
$partCount = [int][Math]::Ceiling($size / $partSize)
Write-Host ("[1/4] 初始化分片上传：{0:N0} B / {1} 片 x {2} MB" -f $size, $partCount, $PartSizeMB)

$baseUrl = "https://$Bucket.$Endpoint/$Key"
$initOut = Join-Path $tmp 'init.xml'
$code = Invoke-Oss 'POST' "$baseUrl`?uploads" "/$Bucket/${Key}?uploads" 'application/octet-stream' $null $initOut
if ($code -ne 200) { throw "初始化失败 HTTP $code：$(Get-Content $initOut -Raw)" }
$uploadId = ([regex]::Match((Get-Content $initOut -Raw), '<UploadId>([^<]+)</UploadId>')).Groups[1].Value
if (-not $uploadId) { throw "没拿到 UploadId：$(Get-Content $initOut -Raw)" }
Write-Host "       UploadId = $uploadId"

$fs = [System.IO.File]::Open($File, 'Open', 'Read', 'ReadWrite')
$etags = @()
try {
    for ($i = 1; $i -le $partCount; $i++) {
        $offset = [int64]($i - 1) * $partSize
        $len = [Math]::Min($partSize, $size - $offset)
        $buf = New-Object byte[] $len
        $fs.Position = $offset
        $read = 0
        while ($read -lt $len) {
            $n = $fs.Read($buf, $read, [int]($len - $read))
            if ($n -le 0) { throw "读文件提前结束（片 $i）" }
            $read += $n
        }
        $partFile = Join-Path $tmp ("part{0:D4}" -f $i)
        [System.IO.File]::WriteAllBytes($partFile, $buf)
        $resource = "/$Bucket/$Key`?partNumber=$i&uploadId=$uploadId"
        $ok = $false
        for ($try = 1; $try -le 3 -and -not $ok; $try++) {
            $out = Join-Path $tmp ("r{0:D4}.txt" -f $i)
            $code = Invoke-Oss 'PUT' "$baseUrl`?partNumber=$i&uploadId=$uploadId" $resource '' $partFile $out
            if ($code -eq 200) {
                $etag = Get-HeaderValue "$($out).h" 'ETag'
                if (-not $etag) { $etag = Get-HeaderValue "$($out).h" 'x-oss-etag' }
                if (-not $etag) { throw "片 $i 没有 ETag" }
                $etags += [pscustomobject]@{ N = $i; ETag = $etag }
                Write-Host ("       片 {0}/{1} OK  {2:N1} MB" -f $i, $partCount, ($len / 1MB))
                $ok = $true
            } else {
                Write-Host ("       片 {0} 失败 HTTP {1}（第 {2} 次），重试…" -f $i, $code, $try)
                Start-Sleep -Seconds (2 * $try)
            }
        }
        if (-not $ok) { throw "片 $i 连续失败" }
        Remove-Item $partFile -Force -ErrorAction SilentlyContinue
    }
} finally {
    $fs.Close()
}

Write-Host '[2/4] 完成分片上传…'
$xml = New-Object System.Text.StringBuilder
[void]$xml.Append('<CompleteMultipartUpload>')
foreach ($e in $etags) {
    [void]$xml.Append("<Part><PartNumber>$($e.N)</PartNumber><ETag>$($e.ETag)</ETag></Part>")
}
[void]$xml.Append('</CompleteMultipartUpload>')
$bodyFile = Join-Path $tmp 'complete.xml'
[System.IO.File]::WriteAllText($bodyFile, $xml.ToString(), (New-Object System.Text.UTF8Encoding($false)))
$out = Join-Path $tmp 'done.xml'
$code = Invoke-Oss 'POST' "$baseUrl`?uploadId=$uploadId" "/$Bucket/$Key?uploadId=$uploadId" 'application/xml' $bodyFile $out
if ($code -ne 200) { throw "合并失败 HTTP $code：$(Get-Content $out -Raw)" }

Write-Host '[3/4] 校验远端大小…'
$head = Join-Path $tmp 'head.txt'
& $curl -sS -I -m 60 -o $head $baseUrl | Out-Null
$remoteLen = (Get-Content $head -Encoding UTF8 | Where-Object { $_ -match '^Content-Length:' } | Select-Object -Last 1) -replace '\D', ''
Write-Host ("      本地 {0:N0} B / 远端 {1} B → {2}" -f $size, $remoteLen, $(if ($remoteLen -eq [string]$size) { 'MATCH' } else { '不一致！' }))

Write-Host '[4/4] 硬链接到 dist\全新电脑安装包…'
$pkgZip = Join-Path $root 'dist\全新电脑安装包\mc-anime-client.zip'
if (Test-Path $pkgZip) { Remove-Item $pkgZip -Force }
New-Item -ItemType HardLink -Path $pkgZip -Target $File | Out-Null

Remove-Item $tmp -Recurse -Force -ErrorAction SilentlyContinue
$sha = (Get-FileHash $File -Algorithm SHA256).Hash
Write-Host ("DONE  sha256={0}" -f $sha)
