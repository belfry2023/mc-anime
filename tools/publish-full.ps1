# 重打「全新电脑整包」并上传到 Release（大文件，会跑很久）
$ErrorActionPreference = 'Stop'
$root = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$payload = Join-Path $root 'dist\release\payload'
$zip = Join-Path $root 'dist\release\mc-anime-client.zip'
$name = 'mc-anime-client.zip'
$curl = Join-Path $env:SystemRoot 'System32\curl.exe'
$repo = 'belfry2023/mc-anime'
$relId = '457882421'

Write-Host '[full] 同步最新更新器/版本号进 payload' -ForegroundColor Cyan
Copy-Item (Join-Path $root 'check-update.ps1') (Join-Path $payload 'check-update.ps1') -Force
Copy-Item (Join-Path $root 'update-build.txt') (Join-Path $payload 'update-build.txt') -Force
Copy-Item (Join-Path $root 'launch-game.ps1') (Join-Path $payload 'launch-game.ps1') -Force

Write-Host '[full] 打包 payload…' -ForegroundColor Cyan
if (Test-Path $zip) { Remove-Item $zip -Force }
Push-Location $payload
try { & (Join-Path $env:SystemRoot 'System32\tar.exe') -a -c -f $zip * ; if ($LASTEXITCODE -ne 0) { throw ('tar 失败 ' + $LASTEXITCODE) } } finally { Pop-Location }
$zi = Get-Item $zip
Write-Host ('[full] zip = ' + $zi.Length + ' 字节')

$tok = ((echo "protocol=https`nhost=github.com`npath=$repo.git`n" | git credential fill) | Select-String '^password=') -replace '^password=',''
$a = @('-H', ('Authorization: token ' + $tok), '-H', 'User-Agent: mc-anime', '-H', 'Accept: application/vnd.github+json')
# 先删同名旧资产
$list = & $curl -sS -m 60 @a ("https://api.github.com/repos/$repo/releases/$relId/assets?per_page=100") | ConvertFrom-Json
foreach ($x in @($list)) {
    if ($x.name -eq $name) {
        & $curl -sS -m 60 -o NUL -X DELETE @a ("https://api.github.com/repos/$repo/releases/assets/" + $x.id) | Out-Null
        Write-Host ('[full] 删除旧资产 ' + $x.id)
        for ($k = 0; $k -lt 30; $k++) {
            $still = @(((& $curl -sS -m 60 @a ("https://api.github.com/repos/$repo/releases/$relId/assets?per_page=100") | ConvertFrom-Json)) | Where-Object { $_.name -eq $name })
            if ($still.Count -eq 0) { break }
            Start-Sleep -Seconds 2
        }
    }
}

Write-Host '[full] 开始上传（约 1.9 GB，视网速可能 10~30 分钟）…' -ForegroundColor Cyan
$sw = [Diagnostics.Stopwatch]::StartNew()
$code = & $curl -sS --max-time 7200 -o NUL -w '%{http_code}' -X POST -H ('Authorization: token ' + $tok) -H 'User-Agent: mc-anime' -H 'Content-Type: application/zip' --data-binary ('@' + $zip) ("https://uploads.github.com/repos/$repo/releases/$relId/assets?name=" + $name)
$sw.Stop()
Write-Host ('[full] 上传返回 HTTP ' + $code + '，耗时 ' + [math]::Round($sw.Elapsed.TotalMinutes, 1) + ' 分钟')
if ($code -notmatch '^2') { throw ('上传失败 HTTP ' + $code) }

for ($k = 0; $k -lt 20; $k++) {
    $hit = @(((& $curl -sS -m 60 @a ("https://api.github.com/repos/$repo/releases/$relId/assets?per_page=100") | ConvertFrom-Json)) | Where-Object { $_.name -eq $name })
    if ($hit.Count -gt 0) {
        Write-Host ('[full] 远端资产：' + $hit[0].name + ' ' + $hit[0].size + ' 字节 (id=' + $hit[0].id + ')')
        if ([int64]$hit[0].size -ne [int64]$zi.Length) { throw ('大小不一致：' + $hit[0].size + ' vs ' + $zi.Length) }
        break
    }
    Start-Sleep -Seconds 3
}

# 同步到「全新电脑安装包」目录（硬链接省空间）
$pkgDir = Join-Path $root 'dist\全新电脑安装包'
if (Test-Path $pkgDir) {
    $dst = Join-Path $pkgDir 'mc-anime-client.zip'
    if (Test-Path $dst) { Remove-Item $dst -Force }
    New-Item -ItemType HardLink -Path $dst -Target $zip | Out-Null
    Write-Host ('[full] 已硬链接到 ' + $dst)
}
Write-Host '[full] 完成' -ForegroundColor Green
