$ErrorActionPreference = 'Stop'

# ---- 启动日志：所有输出（含异常）都写进 run-log.txt，配合 bat 的 pause，窗口不会一闪就没 ----
$mkLog = Join-Path $PSScriptRoot 'run-log.txt'
try {
    if ((Test-Path $mkLog) -and ((Get-Item $mkLog).Length -gt 2MB)) { Remove-Item $mkLog -Force -ErrorAction SilentlyContinue }
    Start-Transcript -Path $mkLog -Append -Force | Out-Null
} catch { }
trap {
    $mkMsg = '启动脚本异常：' + $_.Exception.Message
    Write-Host $mkMsg -ForegroundColor Red
    try { Add-Content -Path $mkLog -Value ('[TRAP] ' + $mkMsg) -Encoding UTF8 } catch { }
    Write-Host '把安装目录下的 run-log.txt 发回给整合包作者即可排查。' -ForegroundColor Yellow
    Read-Host '按回车退出'
    exit 1
}

$root     = $PSScriptRoot
$mc       = Join-Path $root 'game\.minecraft'
$java     = Join-Path $root 'jdk\jdk-17.0.21+9\bin\javaw.exe'
if ($env:MC_CONSOLE -eq '1') { $java = $java -replace 'javaw\.exe$','java.exe' }
if (-not (Test-Path $java)) { Write-Host ('[错误] 找不到自带的 Java: ' + $java) -ForegroundColor Red; Write-Host '请确认整合包解压完整，或改用 install 版安装器。' -ForegroundColor Yellow; Read-Host '按回车退出'; exit 1 }

# 精简版运行时（jlink 裁剪）的症状就是：窗口一闪就没、连 logs 文件夹都不生成。
# 这里提前拦下来，别让人对着黑屏猜。
$jdkHome = Join-Path $root 'jdk\jdk-17.0.21+9'
$modSize = 0
try { $modSize = (Get-Item (Join-Path $jdkHome 'lib\modules')).Length } catch { $modSize = 0 }
$jmodCount = 0
try { $jmodCount = @(Get-ChildItem (Join-Path $jdkHome 'jmods') -Filter *.jmod -ErrorAction SilentlyContinue).Count } catch { $jmodCount = 0 }
if ($modSize -lt 80MB -or $jmodCount -lt 50) {
    Write-Host '[错误] 自带的 Java 是精简版（jlink 裁剪过），缺模块会让游戏启动瞬间退出、连 logs 都不会生成。' -ForegroundColor Red
    Write-Host ('  当前 lib\modules = ' + [math]::Round($modSize / 1MB, 1) + ' MB（完整版约 123 MB），jmods = ' + $jmodCount + ' 个（完整版 71 个）') -ForegroundColor Yellow
    Write-Host '  解决：用房主给的「jdk-17完整版.zip」解压，覆盖安装目录里的 jdk 文件夹，然后重新启动游戏。' -ForegroundColor Yellow
    Read-Host '按回车退出'
    exit 1
}
# 临时目录：解压/缓存全部放在整合包自己的 tmp 下，不依赖任何本机绝对路径
$tmpDir = Join-Path $root 'tmp'
if (-not (Test-Path $tmpDir)) { New-Item -ItemType Directory -Path $tmpDir -Force | Out-Null }
$env:TMP  = $tmpDir
$env:TEMP = $tmpDir

# ---- 启动前检查更新（好友包自动生效；不想检查就在 bat 里 set MC_NO_UPDATE=1）----
if ($env:MC_NO_UPDATE -ne '1' -and (Test-Path (Join-Path $root 'check-update.ps1'))) {
    try {
        & (Join-Path $root 'check-update.ps1') -Root $root
    } catch {
        Write-Host ('[更新检查] 跳过：' + $_.Exception.Message) -ForegroundColor DarkYellow
    }
}

# ---- 统一键位（战斗键优先，面板/设置类移到 Alt+，极少用的直接解除）----
# 幂等：只有当 options.txt 里的绑定和方案不一致时才改写；改前备份 options.txt.bak
$KEYMAP = @{
    'key.saveToolbarActivator' = 'key.keyboard.unknown'
    'key.loadToolbarActivator' = 'key.keyboard.unknown'
    'key.epicfight.show_tooltip' = 'key.keyboard.unknown'
    'key.mekanism.details' = 'key.keyboard.unknown'
    'key.mekanism.description' = 'key.keyboard.unknown'
    'key.rimulib.cutscenes' = 'key.keyboard.unknown'
    'key.rimulib.skill_menu' = 'key.keyboard.unknown'
    'key.touhou_little_maid.stt_chat.desc' = 'key.keyboard.unknown'
    'key.maid_weapon.danmaku' = 'key.keyboard.unknown'
    'key.superbwarfare.mark' = 'key.keyboard.unknown'
    'key.superbwarfare.loiter_config' = 'key.keyboard.unknown'
    'key.superbwarfare.disconnect_towing' = 'key.keyboard.unknown'
    'key.touhou_maid_affection.kiss_carried_maid' = 'key.keyboard.unknown'
    'key.touhou_maid_affection.kiss_targeted_maid' = 'key.keyboard.unknown'
    'key.touhou_maid_affection.lap_pillow_angle_lock' = 'key.keyboard.unknown'
    'key.maidmarriage.pet_head' = 'key.keyboard.unknown'
    'iris.keybind.shaderPackSelection' = 'key.keyboard.unknown'
    'key.superbwarfare.config' = 'key.keyboard.o:ALT'
    'key.millenaire.villages' = 'key.keyboard.v:ALT'
    'key.millenaire.escorts' = 'key.keyboard.g:ALT'
    'key.millenaire.info_panel' = 'key.keyboard.m:ALT'
    'key.superbwarfare.free_camera' = 'key.keyboard.comma:ALT'
    'key.touhou_little_maid.dismount.desc' = 'key.keyboard.c:ALT'
    'key.tacz.inspect.desc' = 'key.keyboard.h'
    'key.tacz.interact.desc' = 'key.keyboard.o'
    'key.fcp.engine_toggle' = 'key.keyboard.h:ALT'
    'key.superbwarfare.edit_mode' = 'key.keyboard.d:ALT'
    'key.tacz.zoom.desc' = 'key.keyboard.n:ALT'
    'key.mekanism.mode' = 'key.keyboard.semicolon:ALT'
    'iris.keybind.toggleShaders' = 'key.keyboard.unknown'
    'key.superbwarfare.active_thermal_imaging' = 'key.keyboard.i:ALT'
    'key.superbwarfare.release_decoy' = 'key.keyboard.b:ALT'
    'key.superbwarfare.unload_passengers' = 'key.keyboard.u:ALT'
    'key.epicysm.settings' = 'key.keyboard.e:ALT'
    'key.structurize.move_up' = 'key.keyboard.page.up'
    'key.structurize.move_down' = 'key.keyboard.page.down'
    'key.epicfight.switch_mode' = 'key.keyboard.f'
}
try {
    $opt = Join-Path $mc 'options.txt'
    if (Test-Path $opt) {
        $lines = [System.IO.File]::ReadAllLines($opt, [System.Text.Encoding]::UTF8)
        $out = New-Object System.Collections.Generic.List[string]
        $changed = $false
        $fixed = 0
        foreach ($l in $lines) {
            if ($l -match '^key_Scene') {
                $out.Add(($l -replace ':(key\..*)$', ':key.keyboard.unknown')); $changed = $true; continue
            }
            if ($l -match '^key_key\.mc_anime\.') { $changed = $true; continue }
            if ($l -match '^key_key\.sexmod\.customize:key\.keyboard\.keypad\.5$') {
                $out.Add('key_key.sexmod.customize:key.keyboard.unknown'); $changed = $true; continue
            }
            if ($l -match '^key_(.+?):') {
                $nm = $Matches[1]
                if ($KEYMAP.ContainsKey($nm)) {
                    $want = 'key_' + $nm + ':' + $KEYMAP[$nm]
                    if ($l -ne $want) { $out.Add($want); $changed = $true; $fixed++; continue }
                }
            }
            $out.Add($l)
        }
        if ($changed) {
            Copy-Item $opt ($opt + '.bak') -Force
            [System.IO.File]::WriteAllLines($opt, $out, (New-Object System.Text.UTF8Encoding($false)))
            Write-Host ('[键位] 已统一 ' + $fixed + ' 项：战斗/移动/载具用裸键，面板与设置类移到 Alt+（详见 键位说明.md）。') -ForegroundColor DarkGray
        }
    }
} catch {
    Write-Host ('[键位] 跳过：' + $_.Exception.Message) -ForegroundColor DarkYellow
}

# ---- 启动前清理：女仆模型包的 .bak 垃圾（动辄上百份、每份 450KB）与已移除模组的残留包 ----
try {
    $packDir = Join-Path $mc 'tlm_custom_pack'
    if (Test-Path $packDir) {
        $junk = Get-ChildItem $packDir -Filter '.contract-fox-original-*.bak' -Force -ErrorAction SilentlyContinue
        if ($junk) {
            $mb = [math]::Round(($junk | Measure-Object Length -Sum).Sum / 1MB, 1)
            $junk | Remove-Item -Force -ErrorAction SilentlyContinue
            Write-Host ('[清理] 删除女仆模型备份垃圾 ' + $junk.Count + ' 个（' + $mb + ' MB）。') -ForegroundColor DarkGray
        }
        $jenny = Join-Path $packDir 'mc-anime-jenny.zip'
        if (Test-Path $jenny) { Remove-Item $jenny -Force -ErrorAction SilentlyContinue }
    }
} catch { }

# ---- 启动前自检：按 modlist.json 清理「已从整合包移除」的模组 jar ----
# modlist.json 由发版流程按当前包的 mods 目录生成（规范清单）。本地多出来的 jar 会被移到
# mods\_obsolete\ 而不是直接删掉，想回退还能拿回来；这样客户端不会带着已废弃模组启动
# （例如会导致闪退的 WoM 武器包、会卡死的血浴包、会导致 mod channel 不匹配的珍妮）。
try {
    $listFile = Join-Path $mc 'modlist.json'
    $modsDir = Join-Path $mc 'mods'
    if ((Test-Path $listFile) -and (Test-Path $modsDir)) {
        $canon = Get-Content $listFile -Raw -Encoding UTF8 | ConvertFrom-Json
        if ($canon -and $canon.mods) {
            $set = New-Object 'System.Collections.Generic.HashSet[string]' ([StringComparer]::OrdinalIgnoreCase)
            foreach ($n in @($canon.mods)) { if ($n) { [void]$set.Add([string]$n) } }
            $stale = @()
            foreach ($f in Get-ChildItem $modsDir -File -Filter '*.jar' -ErrorAction SilentlyContinue) {
                if (-not $set.Contains($f.Name)) { $stale += $f }
            }
            if ($stale.Count -gt 0) {
                $trash = Join-Path $modsDir '_obsolete'
                if (-not (Test-Path $trash)) { New-Item -ItemType Directory -Path $trash -Force | Out-Null }
                foreach ($f in $stale) {
                    try { Move-Item $f.FullName (Join-Path $trash $f.Name) -Force } catch { }
                    Write-Host ('[自检] 已移除过期模组：' + $f.Name) -ForegroundColor DarkYellow
                }
                Write-Host ('[自检] 共清理 ' + $stale.Count + ' 个已从整合包移除的模组（备份在 mods\_obsolete）。') -ForegroundColor Yellow
            }
        }
    }
} catch { }

$natives  = Join-Path $mc 'natives'
$forgeVer = '1.20.1-forge-47.4.29'

function Test-Allowed($lib) {
    if (-not $lib.rules) { return $true }
    $allow = $false
    foreach ($r in $lib.rules) {
        $ok = $true
        if ($r.os -and $r.os.name -and $r.os.name -ne 'windows') { $ok = $false }
        if ($r.features) { $ok = $false }
        if ($ok) {
            if ($r.action -eq 'disallow') { return $false }
            if ($r.action -eq 'allow') { $allow = $true }
        }
    }
    return $allow
}

function Expand-Args($list, $map) {
    $out = New-Object System.Collections.Generic.List[string]
    foreach ($a in $list) {
        if ($a -is [string]) {
            $s = $a
        } elseif ($a.value) {
            if (-not (Test-Allowed $a)) { continue }
            $s = ($a.value -join ' ')
        } else { continue }
        foreach ($k in $map.Keys) { $s = $s.Replace('${' + $k + '}', [string]$map[$k]) }
        if ($s -match '\$\{') { continue }
        $out.Add($s)
    }
    return $out
}


# 安装版：昵称从同目录 username.txt 读取
# 注意：Minecraft 昵称只能是 英文字母/数字/下划线（1~16 个），且每个人必须不同，
#       否则进别人服务器会报「此名称已被占用」（两个人同名）或「Invalid characters」。
$nameFile = Join-Path $root 'username.txt'
$name = ''
if (Test-Path $nameFile) { $name = (Get-Content $nameFile -Raw).Trim() }

if ([string]::IsNullOrWhiteSpace($name)) {
    $guess = $env:USERNAME
    if ([string]::IsNullOrWhiteSpace($guess)) { $guess = 'Player' + (Get-Random -Minimum 1000 -Maximum 9999) }
    $name = $guess
    try { Set-Content -Path $nameFile -Value $name -Encoding UTF8 } catch { }
    Write-Host ('[提示] 没有 username.txt，已用电脑账户名「' + $name + '」作为昵称并写入 username.txt；想改名就编辑它（要和其他人不一样）。') -ForegroundColor Yellow
}

$clean = ($name -replace '[^A-Za-z0-9_]', '')
if ([string]::IsNullOrWhiteSpace($clean)) { $clean = 'Player' + (Get-Random -Minimum 1000 -Maximum 9999) }
if ($clean.Length -gt 16) { $clean = $clean.Substring(0, 16) }
if ($clean -ne $name) {
    Write-Host ('[提示] 昵称「' + $name + '」含非法字符（只能是英文字母/数字/下划线），已改按「' + $clean + '」启动。') -ForegroundColor Yellow
    $name = $clean
}
$mem = '6G'
if (Test-Path (Join-Path $root 'memory.txt')) { $mem = (Get-Content (Join-Path $root 'memory.txt') -Raw).Trim() }

# 规范化内存写法：'4' / '4g' / '4GB' / '4096M' 之类都收敛成 '<n>G'，避免 -Xmx4 这种非法值
$wantGB = 0
try { if ($mem -notmatch '^\s*\d+\s*[mM]') { $wantGB = [int](($mem -replace '[^0-9]', '')) } } catch { $wantGB = 0 }
if ($wantGB -lt 2 -or $wantGB -gt 64) { $wantGB = 4 }
$mem = ($wantGB.ToString() + 'G')

# 按本机物理内存自动收敛 -Xmx，避免 JVM 初始化失败（Initial heap size ... larger than maximum heap size / Could not reserve enough space）
try {
    $ramGB  = [math]::Floor((Get-CimInstance Win32_ComputerSystem).TotalPhysicalMemory / 1GB)
    $maxGB  = [math]::Max(2, [math]::Floor($ramGB * 0.6))
    if ($wantGB -gt $maxGB) {
        Write-Host ('[提示] 本机内存约 ' + $ramGB + 'G，堆内存自动从 ' + $wantGB + 'G 下调到 ' + $maxGB + 'G') -ForegroundColor Yellow
        $mem = ($maxGB.ToString() + 'G')
    }
} catch { }
$vanilla = Get-Content (Join-Path $mc 'versions\1.20.1\1.20.1.json') -Raw | ConvertFrom-Json
$forge   = Get-Content (Join-Path $mc "versions\$forgeVer\$forgeVer.json") -Raw | ConvertFrom-Json
$libRoot = Join-Path $mc 'libraries'

$libs = New-Object System.Collections.Generic.List[string]
foreach ($l in $vanilla.libraries) {
    if (-not (Test-Allowed $l)) { continue }
    if ($l.downloads -and $l.downloads.artifact -and $l.downloads.artifact.path) {
        $libs.Add((Join-Path $libRoot $l.downloads.artifact.path))
    }
    if ($l.natives -and $l.natives.windows) {
        $nkey = $l.natives.windows
        $jar = $l.downloads.classifiers.$nkey.path
        if ($jar) {
            $jarPath = Join-Path $libRoot $jar
            if (Test-Path $jarPath) {
                Add-Type -AssemblyName System.IO.Compression.FileSystem
                $zip = [System.IO.Compression.ZipFile]::OpenRead($jarPath)
                foreach ($e in $zip.Entries) {
                    if ($e.Name -eq '') { continue }
                    $dest = Join-Path $natives $e.Name
                    if (-not (Test-Path $dest)) { [System.IO.Compression.ZipFileExtensions]::ExtractToFile($e, $dest, $true) }
                }
                $zip.Dispose()
            }
        }
    }
}
foreach ($l in $forge.libraries) {
    if (-not (Test-Allowed $l)) { continue }
    if ($l.downloads -and $l.downloads.artifact -and $l.downloads.artifact.path) {
        $libs.Add((Join-Path $libRoot $l.downloads.artifact.path))
    }
}

$cpEntries = @((Join-Path $mc 'libraries\net\minecraft\client\1.20.1-20230612.114412\client-1.20.1-20230612.114412-extra.jar'))
$cpEntries += $libs
$cp = $cpEntries -join ';'

$map = @{
    'auth_player_name'    = $name
    'version_name'        = $forgeVer
    'game_directory'      = $mc
    'assets_root'         = (Join-Path $mc 'assets')
    'assets_index_name'   = '5'
    'auth_uuid'           = '00000000000000000000000000000000'
    'auth_access_token'   = '0'
    'clientid'            = ''
    'auth_xuid'           = ''
    'user_type'           = 'legacy'
    'version_type'        = 'release'
    'natives_directory'   = $natives
    'launcher_name'       = 'PCL'
    'launcher_version'    = '9.3'
    'classpath'           = $cp
    'library_directory'   = $libRoot
    'classpath_separator' = ';'
}

$jvmArgs  = @(Expand-Args $vanilla.arguments.jvm $map)
$jvmArgs += @(Expand-Args $forge.arguments.jvm $map)
$gameArgs = @(Expand-Args $vanilla.arguments.game $map)
$gameArgs += @(Expand-Args $forge.arguments.game $map)

$cmdArgs = New-Object System.Collections.Generic.List[string]
$cmdArgs.Add('-Xms1G'); $cmdArgs.Add('-Xmx' + $mem); $cmdArgs.Add('-XX:+UseG1GC')
$cmdArgs.Add('-Djava.io.tmpdir=' + $tmpDir)
$cmdArgs.Add('--add-opens=java.base/java.util=ALL-UNNAMED')
$cmdArgs.Add('--add-opens=java.base/java.util=rhino')
$cmdArgs.Add('--add-opens=java.base/java.util.concurrent=ALL-UNNAMED')
foreach ($x in $jvmArgs) { $cmdArgs.Add($x) }
$cmdArgs.Add($forge.mainClass)
foreach ($x in $gameArgs) { $cmdArgs.Add($x) }
$cmdArgs.Add('--width'); $cmdArgs.Add('1280')
$cmdArgs.Add('--height'); $cmdArgs.Add('720')

# 同目录有 connect.txt 就自动进服（100.x.x.x:25565 这种）
$connectFile = Join-Path $root 'connect.txt'
if (Test-Path $connectFile) {
    $addr = (Get-Content $connectFile -Raw).Trim()
    if ($addr) { $cmdArgs.Add('--quickPlayMultiplayer'); $cmdArgs.Add($addr); Write-Host ('auto connect -> ' + $addr) }
}

Get-CimInstance Win32_Process -Filter "Name='java.exe'" | ForEach-Object {
    $cl = $_.CommandLine
    if ($cl -and ($cl -match 'BootstrapLauncher|1\.20\.1-forge|forge.*win_args')) {
        Write-Host "stopping old java $($_.ProcessId)"
        Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue
    }
}

$quoted = foreach ($a in $cmdArgs) {
    if ($a -match '\s') { '"' + $a + '"' } else { $a }
}
$argLine = $quoted -join ' '

$psi = New-Object System.Diagnostics.ProcessStartInfo
$psi.FileName = $java
$psi.Arguments = $argLine
$psi.WorkingDirectory = $mc
$psi.UseShellExecute = $true
$psi.WindowStyle = 'Normal'

# ---- 控制台诊断模式：设置环境变量 MC_CONSOLE=1 后运行，用 java.exe 并把输出写到文件 ----
if ($env:MC_CONSOLE -eq '1') {
    $outF = Join-Path $root 'run-out.txt'
    $errF = Join-Path $root 'run-err.txt'
    Remove-Item $outF, $errF -ErrorAction SilentlyContinue
    Write-Host '=== 诊断模式（java.exe）==='
    Write-Host ('java = ' + $java)
    $proc = Start-Process -FilePath $java -ArgumentList $argLine -WorkingDirectory $mc -NoNewWindow -PassThru -RedirectStandardOutput $outF -RedirectStandardError $errF
    Write-Host ('started pid ' + $proc.Id + ' args ' + $cmdArgs.Count)
    $proc | Wait-Process -Timeout 30 -ErrorAction SilentlyContinue
    if ($proc.HasExited) {
        Write-Host ('[结果] 进程已退出，退出码 ' + $proc.ExitCode) -ForegroundColor Red
        Write-Host '--- stdout (run-out.txt) 末尾 40 行 ---' -ForegroundColor Cyan
        if (Test-Path $outF) { Get-Content $outF -Tail 40 }
        Write-Host '--- stderr (run-err.txt) 末尾 60 行 ---' -ForegroundColor Cyan
        if (Test-Path $errF) { Get-Content $errF -Tail 60 }
    } else {
        Write-Host '[结果] 30 秒内没有退出（进程还活着）' -ForegroundColor Green
    }
    Read-Host '把上面的内容整段复制发我，然后按回车'
    exit 0
}

$p = [System.Diagnostics.Process]::Start($psi)
Write-Host "started pid $($p.Id) args $($cmdArgs.Count)"

Start-Sleep -Seconds 8
if ($p.HasExited) {
    Write-Host ('[错误] 游戏进程启动后立刻退出了，退出码 ' + $p.ExitCode) -ForegroundColor Red
    $log = Join-Path $mc 'logs\latest.log'
    if (Test-Path $log) { Write-Host '--- logs\latest.log 末尾 40 行 ---' -ForegroundColor Cyan; Get-Content $log -Tail 40 }
    $cr = Join-Path $mc 'crash-reports'
    if (Test-Path $cr) { $last = Get-ChildItem $cr -Filter *.txt -ErrorAction SilentlyContinue | Sort-Object LastWriteTime | Select-Object -Last 1; if ($last) { Write-Host ('--- 最新崩溃报告: ' + $last.Name + ' ---') -ForegroundColor Cyan; Get-Content $last.FullName -Tail 40 } }
    Read-Host '把上面的内容截图发给我，然后按回车退出'
} else {
    Write-Host '游戏已启动（窗口会在几秒后出现，第一次启动较慢请耐心等）' -ForegroundColor Green
    Read-Host '可以按回车关闭这个窗口（游戏继续运行）'
}


