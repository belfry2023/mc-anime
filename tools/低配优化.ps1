# 低配优化（给配置较弱的电脑用）
# 作用：把客户端画质/视距/粒子/光影降到不吃性能的档位，减少内存与显存压力。
# 用法：双击根目录的「低配优化.bat」，或在 PowerShell 里运行本脚本。
# 恢复：把 options.txt.bak-lowend 改名回 options.txt 即可。
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$Candidates = @(
    (Join-Path $ScriptDir 'game\.minecraft\options.txt'),
    (Join-Path (Split-Path -Parent $ScriptDir) 'game\.minecraft\options.txt'),
    (Join-Path $ScriptDir '..\game\.minecraft\options.txt')
)
$Opt = $Candidates | Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $Opt) {
    Write-Host '没找到 options.txt。请把这个脚本放在游戏根目录（和 启动游戏.bat 同一层）再运行。' -ForegroundColor Red
    Read-Host '按回车退出'
    exit 1
}
$Opt = (Resolve-Path $Opt).Path
$Root = Split-Path -Parent $Opt   # game\.minecraft
Write-Host ('目标：' + $Opt) -ForegroundColor Cyan

$Backup = $Opt + '.bak-lowend'
if (-not (Test-Path $Backup)) { Copy-Item $Opt $Backup -Force; Write-Host ('已备份 → ' + (Split-Path -Leaf $Backup)) -ForegroundColor DarkGray }

$Text = Get-Content $Opt -Raw -Encoding UTF8
$Want = [ordered]@{
    'renderDistance'        = '8'
    'simulationDistance'    = '6'
    'entityDistanceScaling' = '0.5'
    'particles'             = '2'
    'graphicsMode'          = '0'
    'ao'                    = 'false'
    'renderClouds'          = 'fast'
    'entityShadows'         = 'false'
    'maxFps'                = '120'
    'mipmapLevels'          = '2'
    'biomeBlendRadius'      = '1'
    'screenEffectScale'     = '0.0'
    'fovEffectScale'        = '0.0'
    'darknessEffectScale'   = '0.0'
    'enableVsync'           = 'false'
    'useNativeTransport'    = 'false'
}
$Changed = 0
foreach ($k in $Want.Keys) {
    $v = $Want[$k]
    $rx = [regex]('(?m)^' + [regex]::Escape($k) + ':.*$')
    if ($rx.IsMatch($Text)) {
        $new = $rx.Replace($Text, ($k + ':' + $v), 1)
        if ($new -ne $Text) { $Text = $new; $Changed++; Write-Host ("  $k → $v") }
    }
    else {
        $Text = $Text.TrimEnd("`r", "`n") + "`n" + $k + ':' + $v + "`n"
        $Changed++
        Write-Host ("  $k = $v（新增）")
    }
}
[System.IO.File]::WriteAllText($Opt, $Text, (New-Object System.Text.UTF8Encoding($false)))

# 光影：Iris 的开关在 config/iris.properties
$Iris = Join-Path $Root 'config\iris.properties'
if (Test-Path $Iris) {
    $IrisText = Get-Content $Iris -Raw -Encoding UTF8
    if ($IrisText -match '(?m)^enableShaders=.*$') {
        $IrisText = [regex]::Replace($IrisText, '(?m)^enableShaders=.*$', 'enableShaders=false')
    }
    else { $IrisText = $IrisText.TrimEnd("`r", "`n") + "`nenableShaders=false`n" }
    [System.IO.File]::WriteAllText($Iris, $IrisText, (New-Object System.Text.UTF8Encoding($false)))
    Write-Host '  光影已关闭（config/iris.properties: enableShaders=false）'
}

# 内存：启动器读 memory.txt（单位 GB），弱机建议 6，强机 8~10
$MemFile = Join-Path $Root 'memory.txt'
Write-Host ''
$MemNow = if (Test-Path $MemFile) { (Get-Content $MemFile -Raw).Trim() } else { '6' }
Write-Host ('当前游戏内存：' + $MemNow + ' GB（改启动器「内存」设置可调，建议物理内存的一半）') -ForegroundColor DarkGray

Write-Host ''
Write-Host ('完成，共修改 ' + $Changed + ' 项。重新启动游戏生效。') -ForegroundColor Green
Write-Host '要恢复原画质：把 options.txt.bak-lowend 改名回 options.txt。' -ForegroundColor DarkGray
if (-not $env:MK_NOPAUSE) { Read-Host '按回车退出' }
