# ============================================================
#  mc-anime 一键安装（朋友侧）
#  1) 从阿里云 OSS 下载整包（支持断点续传、显示进度）
#  2) 解压到指定目录
#  3) 问昵称 / 内存，写 username.txt、memory.txt
#  4) 建桌面快捷方式，直接启动
#  用法：双击「一键安装.bat」，或在 PowerShell 里运行本脚本。
# ============================================================
param(
    [string]$Root = '',
    [string]$LocalZip = '',                              # 已有本地 zip 时直接用（不再下载）
    [string]$ZipUrl = 'https://mc-anime.oss-cn-hangzhou.aliyuncs.com/mc-anime-client.zip',
    [string]$ExpectedSha256 = '03DB28E3F73CA65D8C05AFC61627519903F64B8D13CEB4431CC119F378D5846B',
    [string]$Nick = '',
    [int]$MemoryGB = 0,
    [switch]$Yes,
    [switch]$SkipHash,
    [switch]$SkipLaunch
)
$ErrorActionPreference = 'Stop'
try { [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12 } catch { }

function Line { Write-Host ('  ' + ('-' * 62)) -ForegroundColor DarkGray }
function Step([string]$t) { Write-Host ''; Write-Host ('[*] ' + $t) -ForegroundColor Cyan }
function Ok([string]$t) { Write-Host ('    OK  ' + $t) -ForegroundColor Green }
function Warn([string]$t) { Write-Host ('    !   ' + $t) -ForegroundColor Yellow }
function Die([string]$t) { Write-Host ''; Write-Host ('[X] ' + $t) -ForegroundColor Red; Write-Host ''; Read-Host '按回车关闭' | Out-Null; exit 1 }

$curl = Join-Path $env:SystemRoot 'System32\curl.exe'
$tar = Join-Path $env:SystemRoot 'System32\tar.exe'
if (-not (Test-Path $curl)) { $curl = '' }
if (-not (Test-Path $tar)) { $tar = '' }

Line
Write-Host '        mc-anime 一键安装（国内阿里云直连，不需要梯子）' -ForegroundColor White
Line

# ---------- 1. 安装目录 ----------
if (-not $Root) {
    $def = Join-Path ([Environment]::GetFolderPath('MyDocuments')) 'mc-anime'
    Write-Host ''
    Write-Host ('安装到哪个目录？（直接回车 = ' + $def + '）') -ForegroundColor White
    Write-Host '  注意：不要放在 C:\Program Files 或 OneDrive 同步目录里。' -ForegroundColor DarkGray
    $in = Read-Host '目录'
    if ([string]::IsNullOrWhiteSpace($in)) { $Root = $def } else { $Root = $in.Trim().Trim('"') }
}
if (Test-Path (Join-Path $Root 'launch-game.ps1')) {
    Step ('该目录已经装过游戏：' + $Root)
    if (-not $Yes) {
        Write-Host '  直接启动现有游戏？(Y = 启动，N = 重新安装覆盖)' -ForegroundColor White
        if ((Read-Host '请选择 [Y/n]') -notmatch '^[Nn]') {
            $bat = Join-Path $Root '启动游戏.bat'
            if (Test-Path $bat) { Start-Process -FilePath $bat -WorkingDirectory $Root }
            else { Warn '找不到 启动游戏.bat，请手动运行 launch-game.ps1' }
            Start-Sleep -Seconds 2
            return
        }
    }
}
New-Item -ItemType Directory -Force -Path $Root | Out-Null
$Root = (Resolve-Path $Root).Path
Ok ('安装目录：' + $Root)

# ---------- 2. 下载整包 ----------
$zip = Join-Path $env:TEMP 'mc-anime-client.zip'
if ($LocalZip) { $zip = (Resolve-Path $LocalZip).Path; Step ('使用本地整包：' + $zip) }
else {
    Step '下载游戏整包（约 1.85 GB，首次安装需要几分钟）'
    $remoteLen = 0
    try {
        $head = & $curl -sS -I -m 30 $ZipUrl 2>$null
        foreach ($l in $head) { if ($l -match '^Content-Length:\s*(\d+)') { $remoteLen = [int64]$matches[1] } }
    } catch { }
    if ($remoteLen -gt 0) { Ok ('远端大小：' + [math]::Round($remoteLen / 1MB, 1) + ' MB') }
    $tries = 0
    while ($true) {
        $tries++
        try {
            if ($curl) {
                & $curl -L --progress-bar --max-time 7200 --retry 2 --speed-time 120 --speed-limit 10240 -C - -o $zip $ZipUrl
            } else {
                $old = $ProgressPreference; $ProgressPreference = 'Continue'
                Invoke-WebRequest -Uri $ZipUrl -OutFile $zip -UseBasicParsing -TimeoutSec 7200
                $ProgressPreference = $old
            }
        } catch { Warn ('下载出错：' + $_.Exception.Message) }
        if ((Test-Path $zip) -and ($remoteLen -eq 0 -or (Get-Item $zip).Length -ge $remoteLen)) { break }
        if ($tries -ge 3) { Die '下载失败。请检查网络后重试，或让房主用 U 盘/QQ 把 mc-anime-client.zip 传给你，再双击本脚本（把 zip 放同目录）。' }
        Warn ('下载未完成，第 ' + $tries + ' 次重试（支持断点续传）…')
        Start-Sleep -Seconds 2
    }
    Ok ('下载完成：' + [math]::Round((Get-Item $zip).Length / 1MB, 1) + ' MB')
}

# ---------- 3. 校验 ----------
# 优先用服务器上的 sha256 清单（这样房主换新整包时不必重新发这个脚本）
$expect = $ExpectedSha256
try {
    $shaUrl = ($ZipUrl -replace '/[^/]+$', '/') + 'client-zip.sha256'
    if ($curl) {
        $remote = (& $curl -sS -m 15 "$shaUrl`?t=$([DateTime]::UtcNow.Ticks)" 2>$null) -join ''
        if ($remote -match '([0-9A-Fa-f]{64})') { $expect = $Matches[1]; Ok '已从服务器取到最新校验值' }
    } else {
        $remote = (Invoke-WebRequest -Uri $shaUrl -UseBasicParsing -TimeoutSec 15).Content
        if ($remote -match '([0-9A-Fa-f]{64})') { $expect = $Matches[1]; Ok '已从服务器取到最新校验值' }
    }
} catch { }
if (-not $SkipHash -and $expect) {
    Step '校验文件完整性（约 10~30 秒）'
    $sha = (Get-FileHash $zip -Algorithm SHA256).Hash
    if ($sha.ToUpperInvariant() -ne $expect.ToUpperInvariant()) {
        Warn ('校验不一致：实际 ' + $sha)
        Warn ('期望 ' + $expect)
        Remove-Item $zip -Force -ErrorAction SilentlyContinue
        Die '安装包损坏（常见于下载中断）。已删除坏文件，请重新运行本脚本重下。'
    }
    Ok '校验通过'
}

# ---------- 4. 解压 ----------
Step '解压游戏文件（约 1~2 分钟）'
$sw = [Diagnostics.Stopwatch]::StartNew()
$done = $false
if ($tar) {
    Push-Location $Root
    try { & $tar -x -f $zip 2>$null; if ($LASTEXITCODE -eq 0) { $done = $true } } catch { }
    Pop-Location
}
if (-not $done) {
    try {
        Add-Type -AssemblyName System.IO.Compression.FileSystem
        [System.IO.Compression.ZipFile]::ExtractToDirectory($zip, $Root)
        $done = $true
    } catch { }
}
if (-not $done) { Die '解压失败。可能是磁盘空间不足（需要 4 GB 以上）。' }
$sw.Stop()
Ok ('解压完成，用时 ' + [int]$sw.Elapsed.TotalSeconds + ' 秒')
if (-not (Test-Path (Join-Path $Root 'launch-game.ps1'))) { Die '解压后找不到 launch-game.ps1，可能解压不完整，请删除该目录重试。' }

# ---------- 5. 昵称 ----------
if (-not $Nick) {
    $guess = ($env:USERNAME -replace '[^A-Za-z0-9_]', '')
    if (-not $guess) { $guess = 'Player' }
    if ($guess.Length -gt 16) { $guess = $guess.Substring(0, 16) }
    Write-Host ''
    Write-Host '游戏里显示的名字（只能英文/数字/下划线，1~16 位，不能和别人重复）' -ForegroundColor White
    $in = Read-Host ('昵称（直接回车 = ' + $guess + '）')
    if ([string]::IsNullOrWhiteSpace($in)) { $Nick = $guess } else { $Nick = ($in.Trim() -replace '[^A-Za-z0-9_]', '') }
    if (-not $Nick) { $Nick = 'Player' }
    if ($Nick.Length -gt 16) { $Nick = $Nick.Substring(0, 16) }
}
$Nick = $Nick.Trim()
Set-Content -Path (Join-Path $Root 'username.txt') -Value $Nick -Encoding UTF8
Ok ('昵称：' + $Nick)

# ---------- 6. 内存 ----------
if ($MemoryGB -le 0) {
    $ramGB = 8
    try { $ramGB = [math]::Floor((Get-CimInstance Win32_ComputerSystem).TotalPhysicalMemory / 1GB) } catch { }
    $sug = [math]::Min(8, [math]::Max(2, [math]::Floor($ramGB * 0.5)))
    Write-Host ''
    Write-Host ('分配多少内存给游戏？（你电脑共 ' + $ramGB + 'G，建议 ' + $sug + 'G；2~64 之间）') -ForegroundColor White
    $in = Read-Host ('内存 GB（直接回车 = ' + $sug + '）')
    $MemoryGB = $sug
    if (-not [string]::IsNullOrWhiteSpace($in)) {
        $n = 0
        if ([int]::TryParse(($in -replace '[^0-9]', ''), [ref]$n)) { $MemoryGB = $n }
    }
    if ($MemoryGB -lt 2 -or $MemoryGB -gt 64) { $MemoryGB = $sug }
}
Set-Content -Path (Join-Path $Root 'memory.txt') -Value ($MemoryGB.ToString() + 'G') -Encoding ASCII
Ok ('内存：' + $MemoryGB + 'G')

# ---------- 7. 桌面快捷方式 ----------
Step '创建桌面快捷方式'
$desktop = [Environment]::GetFolderPath('Desktop')
$lnk = Join-Path $desktop '玩 mc-anime.lnk'
$bat = Join-Path $Root '启动游戏.bat'
try {
    $ws = New-Object -ComObject WScript.Shell
    $sc = $ws.CreateShortcut($lnk)
    $sc.TargetPath = $bat
    $sc.WorkingDirectory = $Root
    $sc.IconLocation = "$env:SystemRoot\System32\shell32.dll,13"
    $sc.Description = 'mc-anime 整合包'
    $sc.Save()
    Ok ('桌面快捷方式：' + $lnk)
} catch { Warn ('创建快捷方式失败（不影响玩）：' + $_.Exception.Message) }

# ---------- 8. 启动 ----------
Write-Host ''
Line
Write-Host ('        安装完成！目录：' + $Root) -ForegroundColor Green
Write-Host '        以后双击桌面「玩 mc-anime」就能玩（会自动检查更新）。' -ForegroundColor Green
Write-Host '        第一次启动要 1~3 分钟，黑窗口会一直在，别关它。' -ForegroundColor DarkGray
Line
if (-not $SkipLaunch) {
    Write-Host ''
    Write-Host '现在启动游戏？(Y/n)' -ForegroundColor White
    if ((Read-Host '请选择') -notmatch '^[Nn]') {
        Start-Process -FilePath $bat -WorkingDirectory $Root
        Write-Host '已启动，本窗口可以关掉了。' -ForegroundColor Green
        Start-Sleep -Seconds 3
        return
    }
}
Read-Host '按回车关闭' | Out-Null
