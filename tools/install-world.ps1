param(
    [Parameter(Mandatory = $true)][string]$File,
    [string]$SavesDir = '',
    [switch]$Force
)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
if (-not $SavesDir) { $SavesDir = Join-Path $root 'game\.minecraft\saves' }
if (-not (Test-Path $SavesDir)) { throw "saves 目录不存在: $SavesDir" }
if (-not (Test-Path $File)) { throw "找不到文件: $File" }

$work = Join-Path $env:TEMP ('mcworld_' + [guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $work -Force | Out-Null

try {
    $src = (Resolve-Path $File).Path
    $ext = [System.IO.Path]::GetExtension($src).ToLower()
    $searchRoot = $src

    if (Test-Path $src -PathType Leaf) {
        if ($ext -eq '.zip') {
            Write-Host "[1/3] 解压 zip ..." -ForegroundColor Cyan
            & "$env:SystemRoot\System32\tar.exe" -x -f $src -C $work
            if ($LASTEXITCODE -ne 0) { Expand-Archive -LiteralPath $src -DestinationPath $work -Force }
        }
        elseif ($ext -eq '.rar' -or $ext -eq '.7z') {
            $sevenZip = @(
                'C:\Program Files\7-Zip\7z.exe',
                'C:\Program Files (x86)\7-Zip\7z.exe',
                (Join-Path $root 'tools\7z.exe')
            ) | Where-Object { Test-Path $_ } | Select-Object -First 1
            if (-not $sevenZip) { throw "这是 $ext 压缩包，需要 7-Zip。请装 7-Zip 后重试，或先把里面的文件夹解压出来再拖给我。" }
            Write-Host "[1/3] 用 7-Zip 解压 ..." -ForegroundColor Cyan
            & $sevenZip x $src ("-o" + $work) -y | Out-Null
        }
        else {
            throw "不支持的文件类型: $ext（支持 .zip / .rar / .7z / 文件夹）"
        }
        $searchRoot = $work
    }

    Write-Host "[2/3] 寻找 level.dat ..." -ForegroundColor Cyan
    $levelDat = Get-ChildItem -Path $searchRoot -Recurse -Filter 'level.dat' -File -ErrorAction SilentlyContinue |
        Where-Object { $_.DirectoryName -notmatch '\\backup' } |
        Sort-Object { $_.DirectoryName.Length } |
        Select-Object -First 1
    if (-not $levelDat) { throw "压缩包里没有找到 level.dat，这不像是世界存档（可能是地图的 schematic 或资源包）。" }

    $worldDir = $levelDat.Directory.FullName
    $name = $levelDat.Directory.Name
    if ($name -match '^(world|saves|\d+)$') { $name = '导入的世界' }
    $dest = Join-Path $SavesDir $name
    if (Test-Path $dest) {
        if (-not $Force) {
            $i = 2
            while (Test-Path ($dest + " ($i)")) { $i++ }
            $dest = $dest + " ($i)"
        }
        else {
            Write-Host "    覆盖已存在的同名世界: $dest" -ForegroundColor Yellow
            Remove-Item $dest -Recurse -Force
        }
    }

    Write-Host "[3/3] 复制到 $dest ..." -ForegroundColor Cyan
    Copy-Item -LiteralPath $worldDir -Destination $dest -Recurse -Force

    $size = [math]::Round(((Get-ChildItem $dest -Recurse -File | Measure-Object Length -Sum).Sum / 1MB), 1)
    Write-Host ""
    Write-Host "完成！世界已装到:" -ForegroundColor Green
    Write-Host "  $dest  ($size MB)"
    Write-Host "进游戏 -> 单人游戏 -> 列表里点刷新（或退回主菜单再进来）即可看到。" -ForegroundColor Gray
}
finally {
    if (Test-Path $work) { Remove-Item $work -Recurse -Force -ErrorAction SilentlyContinue }
}
