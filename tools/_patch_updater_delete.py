import io, os

files = ['check-update.ps1', os.path.join('dist', 'release', 'payload', 'check-update.ps1')]

func = '''function Remove-Obsolete($mf) {
    if (-not $mf -or -not $mf.deleted) { return 0 }
    $n = 0
    foreach ($rel in @($mf.deleted)) {
        if (-not $rel) { continue }
        $target = Join-Path $Root ([string]$rel).Replace('/', '\\')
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
                Say ("   已清理旧文件: " + [string]$rel) 'Gray'
            } catch {
                Say ("   清理失败: " + $h.FullName) 'DarkYellow'
            }
        }
    }
    return $n
}

'''

call = '''# ---------- 1.5) 清理废弃文件（manifest.deleted，支持 * 通配符）----------
$removedObsolete = Remove-Obsolete $manifest
if ($removedObsolete -gt 0) { Say ("已删除废弃文件 " + $removedObsolete + " 个（旧版残留 mod 等）") 'Gray' }

'''

for f in files:
    if not os.path.exists(f):
        print('MISSING', f)
        continue
    s = io.open(f, encoding='utf-8-sig').read()
    if 'Remove-Obsolete' in s:
        print('already patched', f)
        continue
    a = 'if ($needPatch) {'
    if a not in s:
        print('MISS anchor needPatch in', f)
        continue
    idx = s.index(a)
    s = s[:idx] + func + s[idx:]
    b = '# ---------- 2) '
    j = s.find(b)
    if j < 0:
        print('MISS anchor section2 in', f)
        continue
    s = s[:j] + call + s[j:]
    io.open(f, 'w', encoding='utf-8-sig', newline='\r\n').write(s)
    print('patched', f)
