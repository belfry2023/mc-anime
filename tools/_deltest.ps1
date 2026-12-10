$Root = 'C:\Users\belfry\workspaceRE\mc-anime\tmp\deltest'
function Say($m, $c) { Write-Host $m }

function Remove-Obsolete($mf) {
    if (-not $mf -or -not $mf.deleted) { return 0 }
    $n = 0
    foreach ($rel in @($mf.deleted)) {
        if (-not $rel) { continue }
        $target = Join-Path $Root ([string]$rel).Replace('/', '\')
        $hits = @()
        if ($target -match '[*?]') {
            $hits = @(Get-ChildItem -Path $target -Force -ErrorAction SilentlyContinue)
        } elseif (Test-Path -LiteralPath $target) {
            $hits = @(Get-Item -LiteralPath $target -Force -ErrorAction SilentlyContinue)
        }
        foreach ($h in $hits) {
            try {
                Remove-Item -LiteralPath $h.FullName -Force -Recurse -ErrorAction Stop
                $n++
                Say ("   cleaned: " + [string]$rel) 'Gray'
            } catch {
                Say ("   FAILED: " + $h.FullName) 'DarkYellow'
            }
        }
    }
    return $n
}

$root2 = 'C:\Users\belfry\workspaceRE\mc-anime\tmp\deltest'
New-Item -ItemType Directory -Force -Path (Join-Path $root2 'game\.minecraft\mods') | Out-Null
Set-Content (Join-Path $root2 'game\.minecraft\mods\JennySP-forge-1.20.1-2.7.4.jar') 'x'
Set-Content (Join-Path $root2 'game\.minecraft\mods\keep_me.jar') 'x'

$mf = [pscustomobject]@{ deleted = @('game/.minecraft/mods/*JennySP*.jar', 'game/.minecraft/mods/*jenny*.jar') }
$n = Remove-Obsolete $mf
Write-Host ('removed=' + $n)
Write-Host ('jenny left: ' + (Test-Path (Join-Path $root2 'game\.minecraft\mods\JennySP-forge-1.20.1-2.7.4.jar')))
Write-Host ('keep left: ' + (Test-Path (Join-Path $root2 'game\.minecraft\mods\keep_me.jar')))
