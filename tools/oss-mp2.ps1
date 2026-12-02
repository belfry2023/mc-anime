$ErrorActionPreference = 'Stop'
$root = 'C:\Users\belfry\workspaceRE\mc-anime'
$bucket = 'mc-anime'; $endpoint = 'oss-cn-hangzhou.aliyuncs.com'; $key = 'mc-anime-client.zip'
$file = Join-Path $root 'dist\release\mc-anime-client.zip'
$partMB = 32

$kv = Get-Content (Join-Path $root 'tools\oss-keys.local.ps1') -Raw
$AK = [regex]::Match($kv, "AccessKeyId\s*=\s*['`"]([^'`"]+)['`"]").Groups[1].Value
$SK = [regex]::Match($kv, "AccessKeySecret\s*=\s*['`"]([^'`"]+)['`"]").Groups[1].Value
$curl = Join-Path $env:SystemRoot 'System32\curl.exe'
$tmp = Join-Path $root ('dist\_mp2_' + [Guid]::NewGuid().ToString('N').Substring(0, 6))
New-Item -ItemType Directory -Path $tmp -Force | Out-Null

function B64hmac([string]$text) {
    $h = New-Object System.Security.Cryptography.HMACSHA1
    $h.Key = [Text.Encoding]::UTF8.GetBytes($SK)
    return [Convert]::ToBase64String($h.ComputeHash([Text.Encoding]::UTF8.GetBytes($text)))
}

$size = (Get-Item $file).Length
$partSize = [int64]$partMB * 1MB
$count = [int][Math]::Ceiling($size / $partSize)
Write-Host ("文件 {0:N0} B，分 {1} 片" -f $size, $count)

# --- init
$date = [DateTime]::UtcNow.ToString('r')
$res = "/$bucket/${key}?uploads"
$sig = B64hmac ("POST`n`napplication/octet-stream`n$date`n$res")
$out = Join-Path $tmp 'init.xml'; $hd = Join-Path $tmp 'init.h'
$c = & $curl -sS -m 60 -X POST -H "Date: $date" -H "Content-Type: application/octet-stream" -H "Authorization: OSS ${AK}:$sig" -H "Content-Length: 0" -D $hd -o $out -w '%{http_code}' "https://$bucket.$endpoint/$key`?uploads"
if ($c -ne '200') { throw "init HTTP $c : $(Get-Content $out -Raw)" }
$uploadId = [regex]::Match((Get-Content $out -Raw), '<UploadId>([^<]+)</UploadId>').Groups[1].Value
Write-Host "UploadId=$uploadId"

# --- parts
$fs = [System.IO.File]::Open($file, 'Open', 'Read', 'ReadWrite')
$etags = New-Object System.Collections.ArrayList
for ($i = 1; $i -le $count; $i++) {
    $off = [int64]($i - 1) * $partSize
    $len = [int][Math]::Min($partSize, $size - $off)
    $buf = New-Object byte[] $len
    $fs.Position = $off
    $got = 0
    while ($got -lt $len) { $n = $fs.Read($buf, $got, $len - $got); if ($n -le 0) { throw "读文件异常 片$i" }; $got += $n }
    $pf = Join-Path $tmp ("p{0:D4}" -f $i)
    [System.IO.File]::WriteAllBytes($pf, $buf)
    $okPart = $false
    for ($try = 1; $try -le 3 -and -not $okPart; $try++) {
        $date = [DateTime]::UtcNow.ToString('r')
        $res = "/$bucket/$key" + "?partNumber=$i&uploadId=$uploadId"
        $sig = B64hmac ("PUT`n`n`n$date`n$res")
        $body = Join-Path $tmp 'r.txt'; $hh = Join-Path $tmp 'r.h'
        $partUrl = "https://$bucket.$endpoint/$key`?partNumber=$i&uploadId=$uploadId"
        $code = & $curl -sS -m 900 -X PUT -H "Date: $date" -H "Authorization: OSS ${AK}:$sig" -D $hh -o $body --upload-file $pf -w '%{http_code}' $partUrl
        $code = ($code | Select-Object -Last 1)
        if ($code -eq '200') {
            $etag = (Get-Content $hh -Encoding UTF8 | Where-Object { $_ -match '^ETag:' } | Select-Object -Last 1) -replace '^ETag:\s*', ''
            $etag = $etag.Trim().Trim('"')
            [void]$etags.Add([pscustomobject]@{ N = $i; ETag = $etag })
            Write-Host ("  片 {0}/{1} OK ({2:N1} MB)" -f $i, $count, ($len / 1MB))
            $okPart = $true
        } else {
            Write-Host ("  片 {0} HTTP {1}，第 {2} 次重试…" -f $i, $code, $try)
            Start-Sleep -Seconds (2 * $try)
        }
    }
    if (-not $okPart) { throw "片 $i 失败" }
    Remove-Item $pf -Force -ErrorAction SilentlyContinue
}
$fs.Close()

# --- complete
Write-Host '合并分片…'
$sb = New-Object System.Text.StringBuilder
[void]$sb.Append('<CompleteMultipartUpload>')
foreach ($e in $etags) { [void]$sb.Append("<Part><PartNumber>$($e.N)</PartNumber><ETag>$($e.ETag)</ETag></Part>") }
[void]$sb.Append('</CompleteMultipartUpload>')
$xmlFile = Join-Path $tmp 'complete.xml'
$utf8 = New-Object System.Text.UTF8Encoding($false)
[System.IO.File]::WriteAllText($xmlFile, $sb.ToString(), $utf8)
$date = [DateTime]::UtcNow.ToString('r')
$res = "/$bucket/$key" + "?uploadId=$uploadId"
$sig = B64hmac ("POST`n`napplication/xml`n$date`n$res")
$out2 = Join-Path $tmp 'done.xml'
$doneUrl = "https://$bucket.$endpoint/$key`?uploadId=$uploadId"
$code = & $curl -sS -m 120 -X POST -H "Date: $date" -H "Content-Type: application/xml" -H "Authorization: OSS ${AK}:$sig" -o $out2 --data-binary "@$xmlFile" -w '%{http_code}' $doneUrl
$code = ($code | Select-Object -Last 1)
if ($code -ne '200') { throw "complete HTTP $code : $(Get-Content $out2 -Raw)" }
Write-Host '合并成功'

# --- verify + hardlink
$hh = Join-Path $tmp 'head.h'
& $curl -sS -I -m 60 -o $hh "https://$bucket.$endpoint/$key" | Out-Null
$remoteLen = ((Get-Content $hh -Encoding UTF8 | Where-Object { $_ -match '^Content-Length:' } | Select-Object -Last 1) -replace '\D', '')
Write-Host ("本地 {0:N0} / 远端 {1} → {2}" -f $size, $remoteLen, $(if ($remoteLen -eq [string]$size) { 'MATCH' } else { '不一致' }))
$pkg = Join-Path $root 'dist\全新电脑安装包\mc-anime-client.zip'
if (Test-Path $pkg) { Remove-Item $pkg -Force }
New-Item -ItemType HardLink -Path $pkg -Target $file | Out-Null
Remove-Item $tmp -Recurse -Force -ErrorAction SilentlyContinue
Write-Host ('MPDONE sha256=' + (Get-FileHash $file -Algorithm SHA256).Hash)
