# 收集闪退信息（朋友端跑一次即可）
# 产出：桌面\mc-anime-闪退报告.zip
$ErrorActionPreference = 'Continue'

$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$mc   = Join-Path $root 'game\.minecraft'
$out  = Join-Path ([Environment]::GetFolderPath('Desktop')) 'mc-anime-闪退报告.zip'
$stage = Join-Path $env:TEMP ('mcanime-diag-' + [Guid]::NewGuid().ToString('N').Substring(0, 8))

Write-Host '==============================================' -ForegroundColor Cyan
Write-Host '  mc-anime 闪退信息收集' -ForegroundColor Cyan
Write-Host '==============================================' -ForegroundColor Cyan
Write-Host "  安装目录：$root"
Write-Host ''

if (-not (Test-Path $mc)) {
    Write-Host "[错误] 这个文件夹里没有 game\.minecraft，请把本脚本放到安装目录（和 启动游戏.bat 同一层）再运行。" -ForegroundColor Red
    Read-Host '按回车关闭'
    exit 1
}

New-Item -ItemType Directory -Path $stage -Force | Out-Null

# 1. 崩溃报告（最新 3 个）
$crashDir = Join-Path $mc 'crash-reports'
$crashes = @()
if (Test-Path $crashDir) {
    $crashes = Get-ChildItem $crashDir -Filter 'crash-*.txt' | Sort-Object LastWriteTime -Descending | Select-Object -First 3
}
foreach ($c in $crashes) {
    Copy-Item $c.FullName (Join-Path $stage $c.Name) -Force
    Write-Host ("  [崩溃报告] {0}  {1:N0} 字节  {2}" -f $c.Name, $c.Length, $c.LastWriteTime)
}
if ($crashes.Count -eq 0) {
    Write-Host '  [崩溃报告] 一个都没有（说明可能是被强制关闭 / 内存不足，不是 Java 异常）' -ForegroundColor Yellow
}

# 2. latest.log 尾部（300 行）+ 最近 2 个滚动日志
$logFile = Join-Path $mc 'logs\latest.log'
if (Test-Path $logFile) {
    $tail = Get-Content $logFile -Tail 300 -ErrorAction SilentlyContinue
    $tail | Set-Content (Join-Path $stage 'latest-log-tail.txt') -Encoding UTF8
    Write-Host '  [日志] latest.log 尾部 300 行'
}
$oldLogs = Get-ChildItem (Join-Path $mc 'logs') -Filter '*.log.gz' -ErrorAction SilentlyContinue | Sort-Object LastWriteTime -Descending | Select-Object -First 2
foreach ($g in $oldLogs) { Copy-Item $g.FullName (Join-Path $stage $g.Name) -Force }

# 3. 模组清单 + 版本信息
$modDir = Join-Path $mc 'mods'
$modInfo = @()
if (Test-Path $modDir) {
    $modInfo = Get-ChildItem $modDir -Filter '*.jar' | Sort-Object Name | ForEach-Object { "{0}`t{1:N0}" -f $_.Name, $_.Length }
    $modInfo | Set-Content (Join-Path $stage 'mods-list.txt') -Encoding UTF8
    Write-Host ("  [模组] {0} 个 jar" -f (Get-ChildItem $modDir -Filter '*.jar').Count)
}

$verFile = Join-Path $root 'update-build.txt'
$ver = if (Test-Path $verFile) { (Get-Content $verFile -Raw).Trim() } else { '未知' }
@(
    "版本号: $ver"
    "安装目录: $root"
    "收集时间: $(Get-Date -Format 'yyyy-MM-dd HH:mm:ss')"
    "系统: $([Environment]::OSVersion.VersionString)"
    "内存: $([math]::Round((Get-CimInstance Win32_ComputerSystem).TotalPhysicalMemory/1GB,1)) GB"
    "Java 进程数: $((Get-Process javaw,java -ErrorAction SilentlyContinue | Measure-Object).Count)"
) | Set-Content (Join-Path $stage 'env.txt') -Encoding UTF8

# 4. 关键配置（锁定/渲染相关）
$cfgFiles = @(
    'config\epicysm\config.json',
    'config\epicfight-client.toml',
    'config\epicfight-common.toml',
    'config\yes_steve_model-client.toml'
)
foreach ($rel in $cfgFiles) {
    $p = Join-Path $mc $rel
    if (Test-Path $p) {
        $name = 'cfg-' + ($rel -replace '[\\/]', '_')
        Copy-Item $p (Join-Path $stage $name) -Force
        Write-Host "  [配置] $rel"
    }
}

# 5. 打包
if (Test-Path $out) { Remove-Item $out -Force -ErrorAction SilentlyContinue }
try {
    Add-Type -AssemblyName System.IO.Compression.FileSystem -ErrorAction SilentlyContinue
    [System.IO.Compression.ZipFile]::CreateFromDirectory($stage, $out)
} catch {
    Push-Location $stage
    & "$env:SystemRoot\System32\tar.exe" -a -c -f $out * 2>$null
    Pop-Location
}
Remove-Item $stage -Recurse -Force -ErrorAction SilentlyContinue

Write-Host ''
if (Test-Path $out) {
    $size = (Get-Item $out).Length
    Write-Host ("[完成] 已生成：{0}（{1:N0} 字节）" -f $out, $size) -ForegroundColor Green
    Write-Host '把这个 zip 发回给房主即可。' -ForegroundColor Green
    Write-Host ''
    $ans = Read-Host '现在打开所在文件夹吗？(Y/n)'
    if ($ans -ne 'n') { Start-Process explorer.exe "/select,`"$out`"" }
} else {
    Write-Host '[失败] 打包没成功，请手动把 game\.minecraft\crash-reports 里最新的文件发给房主。' -ForegroundColor Red
}
Write-Host ''
Read-Host '按回车关闭'
