param(
  [Parameter(Mandatory = $true)][string]$Url,
  [Parameter(Mandatory = $true)][string]$Out,
  [Parameter(Mandatory = $true)][int64]$Size,
  [int]$Parts = 12
)
$ErrorActionPreference = 'Stop'
$curl = Join-Path $env:SystemRoot 'System32\curl.exe'
$dir = Split-Path -Parent $Out
if (-not (Test-Path $dir)) { New-Item -ItemType Directory -Force $dir | Out-Null }
$tmp = Join-Path $dir ('_dl_' + [Guid]::NewGuid().ToString('N').Substring(0, 6))
New-Item -ItemType Directory -Force $tmp | Out-Null

$chunk = [int64][Math]::Ceiling($Size / $Parts)
$procs = New-Object System.Collections.ArrayList
for ($i = 0; $i -lt $Parts; $i++) {
  $start = $i * $chunk
  $end = [Math]::Min($Size - 1, $start + $chunk - 1)
  if ($start -gt $end) { continue }
  $partFile = Join-Path $tmp ('part' + $i + '.bin')
  $args = @('-sS', '-L', '--retry', '3', '--max-time', '1800', '-r', ("$start-$end"), '-o', $partFile, $Url)
  $p = Start-Process -FilePath $curl -ArgumentList $args -NoNewWindow -PassThru
  [void]$procs.Add([pscustomobject]@{ Proc = $p; File = $partFile; Want = ($end - $start + 1); Index = $i })
}
Write-Host ("[dl] " + $procs.Count + " parts, chunk=" + [math]::Round($chunk / 1MB, 1) + "MB")
$sw = [Diagnostics.Stopwatch]::StartNew()
foreach ($p in $procs) { $p.Proc | Wait-Process -Timeout 1800 }
$sw.Stop()
Write-Host ("[dl] finished in " + [math]::Round($sw.Elapsed.TotalSeconds) + "s")

$ok = $true
foreach ($p in $procs) {
  $have = 0
  if (Test-Path $p.File) { $have = (Get-Item $p.File).Length }
  if ($have -ne $p.Want) { Write-Host ("[dl] part " + $p.Index + " size " + $have + " != " + $p.Want) -ForegroundColor Yellow; $ok = $false }
}
if (-not $ok) {
  Write-Host '[dl] some parts incomplete; retry needed' -ForegroundColor Red
  exit 1
}

if (Test-Path $Out) { Remove-Item $Out -Force }
$fs = [System.IO.File]::Create($Out)
foreach ($p in ($procs | Sort-Object Index)) {
  $in = [System.IO.File]::OpenRead($p.File)
  $in.CopyTo($fs)
  $in.Close()
}
$fs.Close()
Remove-Item $tmp -Recurse -Force -ErrorAction SilentlyContinue
$f = Get-Item $Out
Write-Host ("[dl] " + $f.Name + " = " + $f.Length + " / " + $Size + " bytes")
if ($f.Length -ne $Size) { Write-Host '[dl] size mismatch' -ForegroundColor Red; exit 1 }
