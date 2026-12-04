# -*- coding: utf-8 -*-
import io

p = 'tools/make-update.ps1'
s = io.open(p, encoding='utf-8-sig').read()

old_param = "    [string]$Repo = 'belfry2023/mc-anime'"
new_param = old_param + ",\n    [string[]]$ExtraDelete = @()"
if old_param not in s:
    raise SystemExit('param anchor missing')
if '$ExtraDelete' not in s:
    s = s.replace(old_param, new_param, 1)

anchor = "$deleted = $deleted | Select-Object -Unique"
add = """$deleted = $deleted | Select-Object -Unique
foreach ($extra in $ExtraDelete) {
    $e = ($extra -replace '\\\\', '/').Trim()
    if ($e -and -not ($deleted -contains $e)) { $deleted.Add($e) }
}"""
if '$ExtraDelete = @()' in s and anchor in s and 'foreach ($extra in $ExtraDelete)' not in s:
    s = s.replace(anchor, add, 1)

io.open(p, 'w', encoding='utf-8-sig', newline='\n').write(s)
print('make-update patched:', '$ExtraDelete = @()' in s, 'loop:', 'foreach ($extra in $ExtraDelete)' in s)
