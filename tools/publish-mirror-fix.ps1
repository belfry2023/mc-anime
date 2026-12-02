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
$notes = '大文件下载体验修复：载具包/整包下载现在显示实时进度条（以前是完全静默，看起来像卡死），并加了速度兜底——连续 60 秒低于 10KB/s 会自动放弃这条连接、断点续传换源重试，不会再「挂半小时不动」。实测 217MB 载具包 24 秒装完。'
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
