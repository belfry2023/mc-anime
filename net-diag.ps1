# mc-anime 联网诊断：把「到底哪一层断了」写进 net-log.txt
# 用法：双击「检查网络.bat」，跑完把 net-log.txt 发给作者
param([string]$OutFile)

$ErrorActionPreference = 'Continue'
$root = if ($PSScriptRoot) { $PSScriptRoot } else { (Get-Location).Path }
if (-not $OutFile) { $OutFile = Join-Path $root 'net-log.txt' }

$lines = New-Object System.Collections.Generic.List[string]
function W([string]$t, [string]$color = 'Gray') {
    # 颜色参数容错：非法值退回 Gray，绝不能因为显示问题把整段诊断搞崩
    try { $null = [System.ConsoleColor]$color } catch { $color = 'Gray' }
    Write-Host $t -ForegroundColor $color
    $lines.Add(('[' + (Get-Date -Format 'HH:mm:ss') + '] ' + $t))
}

function TryStep([string]$name, [scriptblock]$body) {
    $sw = [Diagnostics.Stopwatch]::StartNew()
    try {
        $r = & $body
        $sw.Stop()
        W ('  [OK]   ' + $name + ' → ' + $r + '（' + [int]$sw.Elapsed.TotalMilliseconds + ' ms）') 'Green'
    } catch {
        $sw.Stop()
        W ('  [FAIL] ' + $name + ' → ' + $_.Exception.Message + '（' + [int]$sw.Elapsed.TotalMilliseconds + ' ms）') 'Red'
    }
}

$curl = Join-Path $env:SystemRoot 'System32\curl.exe'
$oss  = 'https://mc-anime.oss-cn-hangzhou.aliyuncs.com'

W '============================================================'
W '  mc-anime 联网诊断'
W '============================================================'
W ('  时间：' + (Get-Date -Format 'yyyy-MM-dd HH:mm:ss'))
W ('  主机：' + $env:COMPUTERNAME + '   用户：' + $env:USERNAME)
W ('  系统：' + [System.Environment]::OSVersion.VersionString)
W ''

W '--- 1. 本机网络配置 ---'
try {
    Get-NetIPConfiguration -ErrorAction Stop | Where-Object { $_.NetAdapter.Status -eq 'Up' } | ForEach-Object {
        W ('  ' + $_.InterfaceAlias + '：IPv4=' + (($_.IPv4Address.IPAddress) -join ',') + '  网关=' + (($_.IPv4DefaultGateway.NextHop) -join ','))
    }
} catch { W ('  读取网络配置失败：' + $_.Exception.Message) 'Yellow' }
try {
    $proxy = Get-ItemProperty 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Internet Settings' -ErrorAction Stop
    W ('  系统代理：Enable=' + $proxy.ProxyEnable + '  Server=' + $proxy.ProxyServer)
} catch { W '  读不到系统代理设置' 'Yellow' }
W ('  环境变量代理：HTTP_PROXY=' + $(if ($env:HTTP_PROXY) { $env:HTTP_PROXY } else { '(空)' }) + '  HTTPS_PROXY=' + $(if ($env:HTTPS_PROXY) { $env:HTTPS_PROXY } else { '(空)' }))
W ''

W '--- 2. DNS 解析 ---'
foreach ($h in @('mc-anime.oss-cn-hangzhou.aliyuncs.com', 'github.com', 'www.baidu.com')) {
    TryStep ('解析 ' + $h) {
        $a = Resolve-DnsName -Name $h -Type A -ErrorAction Stop | Where-Object { $_.IPAddress } | Select-Object -First 2 -ExpandProperty IPAddress
        $aaaa = Resolve-DnsName -Name $h -Type AAAA -ErrorAction SilentlyContinue | Where-Object { $_.IPAddress } | Select-Object -First 1 -ExpandProperty IPAddress
        ('A=' + ($a -join ',') + ' AAAA=' + $(if ($aaaa) { $aaaa } else { '无' }))
    }
}
W ''

W '--- 3. TCP 443 连通性 ---'
foreach ($h in @('mc-anime.oss-cn-hangzhou.aliyuncs.com', 'www.baidu.com')) {
    TryStep ('TCP 443 → ' + $h) {
        $c = New-Object System.Net.Sockets.TcpClient
        $iar = $c.BeginConnect($h, 443, $null, $null)
        if (-not $iar.AsyncWaitHandle.WaitOne(8000)) { $c.Close(); throw '连接超时（8 秒）' }
        $c.EndConnect($iar); $c.Close(); '已连通'
    }
}
W ''

W '--- 4. HTTP 请求（curl）---'
foreach ($u in @(($oss + '/mc-anime-update.json'), 'https://www.baidu.com')) {
    TryStep ('curl GET ' + $u) {
        $sink = Join-Path $env:TEMP ('netdiag_' + [guid]::NewGuid().ToString('N'))
        $out = & $curl -sS -L -m 20 --connect-timeout 10 -o $sink -w '%{http_code} %{time_namelookup}s %{time_connect}s %{size_download}B' $u 2>&1
        $code = $LASTEXITCODE
        Remove-Item $sink -ErrorAction SilentlyContinue
        if ($code -ne 0) { throw ('curl 退出码 ' + $code + '：' + ($out -join ' ')) }
        ($out -join ' ')
    }
}
W ''

W '--- 5. HTTP 请求（Windows 自带的 WinHTTP 栈）---'
foreach ($u in @(($oss + '/mc-anime-update.json'))) {
    TryStep ('IWR GET ' + $u) {
        $oldP = $ProgressPreference; $ProgressPreference = 'SilentlyContinue'
        $r = Invoke-WebRequest -Uri $u -UseBasicParsing -TimeoutSec 20 -ErrorAction Stop
        $ProgressPreference = $oldP
        ('HTTP ' + $r.StatusCode + '  ' + $r.Content.Length + ' 字符')
    }
}
W ''

W '--- 6. 清单内容检查（能否解析成 JSON）---'
TryStep '拉取并解析 mc-anime-update.json' {
    $sink = Join-Path $env:TEMP ('netdiag_manifest_' + [guid]::NewGuid().ToString('N') + '.json')
    & $curl -sS -L -m 20 --connect-timeout 10 -o $sink ($oss + '/mc-anime-update.json?t=' + [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()) 2>&1 | Out-Null
    if (-not (Test-Path $sink)) { throw '下载失败' }
    $raw = [System.IO.File]::ReadAllText($sink, [System.Text.Encoding]::UTF8)
    Remove-Item $sink -ErrorAction SilentlyContinue
    $obj = $raw | ConvertFrom-Json
    ('build=' + $obj.build + '  patch=' + $obj.patch + '  字节=' + $raw.Length)
}
W ''

W '--- 7. 本机更新器版本 ---'
$cu = Join-Path $root 'check-update.ps1'
if (Test-Path $cu) {
    W ('  check-update.ps1 = ' + (Get-Item $cu).Length + ' 字节，修改时间 ' + (Get-Item $cu).LastWriteTime)
} else { W '  找不到 check-update.ps1' 'Yellow' }
$ub = Join-Path $root 'update-build.txt'
if (Test-Path $ub) { W ('  update-build.txt = ' + ((Get-Content $ub -Raw).Trim())) }
$rl = Join-Path $root 'run-log.txt'
if (Test-Path $rl) {
    $rli = Get-Item $rl
    W ('  run-log.txt = ' + $rli.Length + ' 字节，最后写入 ' + $rli.LastWriteTime + '（距今 ' + [int]((Get-Date) - $rli.LastWriteTime).TotalMinutes + ' 分钟）')
}
$ls = Join-Path $root 'update-last-seen.txt'
if (Test-Path $ls) { W ('  update-last-seen.txt = ' + ((Get-Content $ls -Raw).Trim()) + '（上次成功确认的线上版本）') }
if (Test-Path $rl) {
    W '  --- run-log.txt 末尾 12 行（带 [时:分:秒] 的才是本次/近期真实记录，其余可能是旧版本残留） ---'
    Get-Content $rl -Encoding UTF8 -ErrorAction SilentlyContinue | Select-Object -Last 12 | ForEach-Object { W ('  ' + $_.Trim()) }
}
W ''
W '============================================================'
W ('  诊断结束，结果已写入：' + $OutFile)
W '  把 net-log.txt 发给作者即可定位问题。'
W '============================================================'

try {
    [System.IO.File]::WriteAllText($OutFile, ($lines -join "`r`n"), (New-Object System.Text.UTF8Encoding($true)))
} catch {
    Write-Host ('写日志失败：' + $_.Exception.Message) -ForegroundColor Red
}
Write-Host ''
Read-Host '按回车关闭'
