# -*- coding: utf-8 -*-
import io, re

p = 'tools/make-update.ps1'
s = io.open(p, encoding='utf-8-sig').read()

# 1) ExtraDelete 改成逗号/分号分隔的单字符串（powershell -File 传数组会被拆成位置参数）
s = s.replace("[string[]]$ExtraDelete = @()", "[string]$ExtraDelete = ''")

# 2) 去重后重建 List（管道结果可能是单个字符串，没有 .Add）
start = s.index("$deleted = $deleted | Select-Object -Unique")
end = s.index("Write-Host (\"改动文件 \"", start)
block = """$deleted = $deleted | Select-Object -Unique

# 用 List 重建（-File 传参时 $deleted 可能退化成字符串，直接 .Add 会报 null）
$delList = New-Object System.Collections.Generic.List[string]
foreach ($d in @($deleted)) { if ($d) { $delList.Add([string]$d) } }
foreach ($extra in ($ExtraDelete -split '[;,]')) {
    $e = ($extra -replace '\\\\', '/').Trim()
    if ($e -and -not $delList.Contains($e)) { $delList.Add($e) }
}
$deleted = $delList

"""
s = s[:start] + block + s[end:]

io.open(p, 'w', encoding='utf-8-sig', newline='\n').write(s)
print('patched')
