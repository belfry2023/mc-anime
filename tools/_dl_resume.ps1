param(
  [Parameter(Mandatory = $true)][string]$Url,
  [Parameter(Mandatory = $true)][string]$Out,
  [Parameter(Mandatory = $true)][int64]$Size,
  [Parameter(Mandatory = $true)][string]$TmpDir,
  [int]$Parts = 12
)
$ErrorActionPreference = 'Stop'
$curl = Join-Path $env:SystemRoot 'System32\curl.exe'
$chunk = [int64][Math]::Ceiling($Size / $Parts)
$extra = Join-Path $TmpDir 'extra.bin'

for ($i = 0; $i -lt $Parts; $i++) {
  $start = $i * $chunk
  $end = [Math]::Min($Size - 1, $start + $chunk - 1)
  if ($start -gt $end) { continue }
  $want = $end - $start + 1
  $partFile = Join-Path $TmpDir ('part' + $i + '.bin')
  if (-not (Test-Path $partFile)) { New-Item -ItemType File -Path $partFile | Out-Null }
  if ((Get-Item $partFile).Length -eq 0) {
    # 从头拉（避免只用后缀造成空洞）
    & $curl -sS -L --retry 3 --max-time 1800 -o $partFile -r ("$start-$end") $Url
  }
  for ($attempt = 1; $attempt -le 40; $attempt++) {
    $have = (Get-Item $partFile).Length
    if ($have -ge $want) { break }
    $s2 = $start + $have
    Write-Host ("[dl] part " + $i + " have " + $have + "/" + $want + " -> resume from " + $s2)
    Remove-Item $extra -Force -ErrorAction SilentlyContinue
    & $curl -sS -L --retry 2 --max-time 900 -o $extra -r ("$s2-$end") $Url
    if ((Test-Path $extra) -and (Get-Item $extra).Length -gt 0) {
      $fs = [System.IO.File]::Open($partFile, 'Append')
      $in = [System.IO.File]::OpenRead($extra)
      $in.CopyTo($fs)
      $in.Close(); $fs.Close()
    } else {
      Start-Sleep -Seconds 3
    }
  }
  $final = (Get-Item $partFile).Length
  Write-Host ("[dl] part " + $i + " = " + $final + " / " + $want)
  if ($final -lt $want) { Write-Host ('[dl] part ' + $i + ' still incomplete') -ForegroundColor Red; exit 1 }
  if ($final -gt $want) {
    $fs = [System.IO.File]::Open($partFile, 'Open'); $fs.SetLength($want); $fs.Close()
  }
}
Remove-Item $extra -Force -ErrorAction SilentlyContinue

if (Test-Path $Out) { Remove-Item $Out -Force }
$fs = [System.IO.File]::Create($Out)
for ($i = 0; $i -lt $Parts; $i++) {
  $partFile = Join-Path $TmpDir ('part' + $i + '.bin')
  if (-not (Test-Path $partFile)) { continue }
  $in = [System.IO.File]::OpenRead($partFile)
  $in.CopyTo($fs); $in.Close()
}
$fs.Close()
$f = Get-Item $Out
Write-Host ("[dl] merged " + $f.Name + " = " + $f.Length + " / " + $Size)
if ($f.Length -ne $Size) { exit 1 }
Add-Type -AssemblyName System.IO.Compression.FileSystem
$z = [System.IO.Compression.ZipFile]::OpenRead($f.FullName)
Write-Host ("[dl] zip OK, entries=" + $z.Entries.Count)
$z.Dispose()
