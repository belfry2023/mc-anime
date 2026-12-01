$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root
$env:PYTHONIOENCODING = 'utf-8'

# 1) 同步到 payload / patch / 客户端副本
$src = Join-Path $root 'check-update.ps1'
foreach ($d in @('dist\release\payload', 'dist\mc-anime-client\payload', 'dist\patch')) {
    Copy-Item $src (Join-Path $root (Join-Path $d 'check-update.ps1')) -Force
    Write-Host ('  同步 -> ' + $d)
}

# 2) 提交
git add -A | Out-Null
$head = (git rev-parse HEAD).Trim()
Write-Host ('  HEAD(before) = ' + $head)

# 3) 发布补丁（中文说明写在脚本里，避免命令行传参被转成 GBK）
$notes = '修复「连不上更新服务器 / 卡很久才动」：①下载源改为镜像优先（gh-proxy → hk.gh-proxy → 直连），直连在国内是被墙的，以前排在第一位，每个文件都要白等 30 秒~5 分钟；②清单抓取只用 curl 且单次最多 10 秒，不再让 .NET 请求挂在被墙的地址上；③本次运行内记住失效的镜像（ghfast.top / ghproxy.net 等已挂），不重复白等。实测清单从 143 秒降到 1 秒。'
& powershell.exe -NoProfile -ExecutionPolicy Bypass -File (Join-Path $root 'tools\make-update.ps1') -Notes $notes -Upload
if ($LASTEXITCODE -ne 0) { throw 'make-update 失败' }

# 4) 重打整包
$pl = Join-Path $root 'dist\release\payload'
$zip = Join-Path $root 'dist\release\mc-anime-client.zip'
Push-Location $pl
try {
    & "$env:SystemRoot\System32\tar.exe" -a -c -f $zip *
    if ($LASTEXITCODE -ne 0) { throw 'tar 打包失败' }
} finally { Pop-Location }
$info = Get-Item $zip
$sha = (Get-FileHash $zip -Algorithm SHA256).Hash.ToLower()
Write-Host ('  整包 ' + $info.Length + ' B  sha256 ' + $sha)

# 5) 上传整包（替换同名资产）
$h = "protocol=https`nhost=github.com`n`n" | & git credential fill 2>$null
$tok = ($h | Where-Object { $_ -like 'password=*' }) -replace '^password=',''
$api = 'https://api.github.com/repos/belfry2023/mc-anime'
$rel = Invoke-RestMethod -Uri "$api/releases/tags/v1.0.0" -Headers @{ Authorization = "token $tok"; 'User-Agent' = 'dsh' } -TimeoutSec 60
foreach ($a in $rel.assets) {
    if ($a.name -eq 'mc-anime-client.zip') {
        Invoke-RestMethod -Method Delete -Uri "$api/releases/assets/$($a.id)" -Headers @{ Authorization = "token $tok"; 'User-Agent' = 'dsh' } -TimeoutSec 60 | Out-Null
        Write-Host ('  删除旧资产 ' + $a.name)
    }
}
Start-Sleep -Seconds 4
$code = & "$env:SystemRoot\System32\curl.exe" -sS -o (Join-Path $root 'dist\release\_up3.json') -w '%{http_code}' --max-time 7200 -X POST -H "Authorization: token $tok" -H 'User-Agent: dsh' -H 'Content-Type: application/zip' --data-binary "@$zip" "https://uploads.github.com/repos/belfry2023/mc-anime/releases/457882421/assets?name=mc-anime-client.zip"
Write-Host ('  上传 HTTP ' + $code)
$up = Get-Content (Join-Path $root 'dist\release\_up3.json') -Raw | ConvertFrom-Json
Write-Host ('  远端 size=' + $up.size + ' digest=' + $up.digest)
if ($up.size -ne $info.Length) { throw '上传后大小不一致' }

# 6) 更新发布说明里的 sha256
$bodyPy = Join-Path $root 'tools\update_release_body.py'
$txt = [System.IO.File]::ReadAllText($bodyPy, [System.Text.Encoding]::UTF8)
$txt = [regex]::Replace($txt, 'sha256 = [0-9A-Fa-f]{64}', ('sha256 = ' + $sha.ToUpper()))
[System.IO.File]::WriteAllText($bodyPy, $txt, (New-Object System.Text.UTF8Encoding($false)))
& 'C:\Users\belfry\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\python\python.exe' $bodyPy

# 7) 硬链接到「全新电脑安装包」+ 提交
$dst = Join-Path $root 'dist\全新电脑安装包\mc-anime-client.zip'
Remove-Item $dst -Force -ErrorAction SilentlyContinue
New-Item -ItemType HardLink -Path $dst -Target $zip | Out-Null
Copy-Item (Join-Path $root 'installer\setup.exe') (Join-Path $root 'dist\全新电脑安装包\setup.exe') -Force
Copy-Item (Join-Path $root 'installer\setup.ps1') (Join-Path $root 'dist\全新电脑安装包\setup.ps1') -Force
git add -A | Out-Null
git -c core.quotepath=false commit -m ('chore: 更新器镜像顺序修复 + 整包重建 ' + $info.Length + 'B / sha256 ' + $sha.Substring(0,16)) | Out-Null
$newHead = (git rev-parse HEAD).Trim()
Write-Host ('  HEAD(after) = ' + $newHead)
Write-Host 'DONE'
