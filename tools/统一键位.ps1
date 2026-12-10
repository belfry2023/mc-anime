param([switch]$DryRun)

$ErrorActionPreference = 'Stop'
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$root = Split-Path -Parent $here
$opt = Join-Path $root 'game\.minecraft\options.txt'

if (-not (Test-Path $opt)) { throw "找不到 options.txt：$opt" }

if ((Get-Process javaw -ErrorAction SilentlyContinue) -and -not $DryRun) {
  Write-Host '[x] 游戏正在运行，请先完全退出游戏再运行本脚本（否则退出时设置会被覆盖）。' -ForegroundColor Red
  exit 1
}

$changes = @(
  @{ n = 'key.saveToolbarActivator'; v = 'key.keyboard.unknown'; why = '快捷栏保存，几乎不用，C 键让给载具' }
  @{ n = 'key.loadToolbarActivator'; v = 'key.keyboard.unknown'; why = '快捷栏读取，几乎不用，X 键让给载具交互' }
  @{ n = 'key.epicfight.show_tooltip'; v = 'key.keyboard.unknown'; why = 'Shift 上挂着提示，蹲跳/载具时很吵' }
  @{ n = 'key.mekanism.details'; v = 'key.keyboard.unknown'; why = 'Shift 的装备详情面板，几乎不用' }
  @{ n = 'key.mekanism.description'; v = 'key.keyboard.unknown'; why = 'Shift+N 的物品说明，几乎不用' }
  @{ n = 'key.rimulib.cutscenes'; v = 'key.keyboard.unknown'; why = '过场系统，极少用，且占方向键' }
  @{ n = 'key.rimulib.skill_menu'; v = 'key.keyboard.unknown'; why = '技能菜单，极少用，且占方向键' }
  @{ n = 'key.touhou_little_maid.stt_chat.desc'; v = 'key.keyboard.unknown'; why = '女仆语音聊天占左键，误触严重' }
  @{ n = 'key.maid_weapon.danmaku'; v = 'key.keyboard.unknown'; why = '女仆弹幕占中键，几乎不用' }
  @{ n = 'key.superbwarfare.mark'; v = 'key.keyboard.unknown'; why = '载具标记占中键，几乎不用' }
  @{ n = 'key.superbwarfare.loiter_config'; v = 'key.keyboard.unknown'; why = '载具游荡配置，极少用' }
  @{ n = 'key.superbwarfare.disconnect_towing'; v = 'key.keyboard.unknown'; why = '解除拖车，极少用，Y 键让给法术' }
  @{ n = 'key.touhou_maid_affection.kiss_carried_maid'; v = 'key.keyboard.unknown'; why = '与趴下（Ctrl+V）冲突' }
  @{ n = 'key.touhou_maid_affection.kiss_targeted_maid'; v = 'key.keyboard.unknown'; why = '与趴下（Ctrl+V）冲突' }
  @{ n = 'key.touhou_maid_affection.lap_pillow_angle_lock'; v = 'key.keyboard.unknown'; why = '膝枕角度锁，几乎不用' }
  @{ n = 'key.maidmarriage.pet_head'; v = 'key.keyboard.unknown'; why = '与 EpicFight 配置（Alt+K）冲突' }
  @{ n = 'iris.keybind.shaderPackSelection'; v = 'key.keyboard.unknown'; why = '光影是次要功能，极少切换光影包，直接解除' }
  @{ n = 'key.superbwarfare.config'; v = 'key.keyboard.o:ALT'; why = '载具配置保持 Alt+O' }
  @{ n = 'key.millenaire.villages'; v = 'key.keyboard.v:ALT'; why = 'V 键四重绑定：村庄界面会打断近战' }
  @{ n = 'key.millenaire.escorts'; v = 'key.keyboard.g:ALT'; why = 'G 键与特殊技冲突' }
  @{ n = 'key.millenaire.info_panel'; v = 'key.keyboard.m:ALT'; why = 'M 键与结构镜像/战术地图冲突' }
  @{ n = 'key.superbwarfare.free_camera'; v = 'key.keyboard.comma:ALT'; why = 'F 是史诗战斗的战斗/普通模式切换，任何含 F 的组合都会误切模式 → 自由视角挪到 Alt+,' }
  @{ n = 'key.touhou_little_maid.dismount.desc'; v = 'key.keyboard.c:ALT'; why = '从女仆抱持中下来挪到 Alt+C' }
  @{ n = 'key.tacz.inspect.desc'; v = 'key.keyboard.h'; why = '持械时必需：检视（H 键归还，载具引擎挪到 Alt+H）' }
  @{ n = 'key.tacz.interact.desc'; v = 'key.keyboard.o'; why = '持械时必需：枪械交互/装弹匣（O 键归还）' }
  @{ n = 'key.fcp.engine_toggle'; v = 'key.keyboard.h:ALT'; why = 'H 键让给枪械检视，载具引擎挪到 Alt+H' }
  @{ n = 'key.superbwarfare.edit_mode'; v = 'key.keyboard.d:ALT'; why = '载具编辑模式挪到 Alt+D' }
  @{ n = 'key.tacz.zoom.desc'; v = 'key.keyboard.n:ALT'; why = 'N 键与载具射击模式冲突' }
  @{ n = 'key.mekanism.mode'; v = 'key.keyboard.semicolon:ALT'; why = '装备模式切换挪到 Alt+;' }
  @{ n = 'iris.keybind.toggleShaders'; v = 'key.keyboard.unknown'; why = '光影是次要功能；且 Alt+L 与原版成就界面冲突，直接解除（要开光影进视频设置）' }
  @{ n = 'key.superbwarfare.active_thermal_imaging'; v = 'key.keyboard.i:ALT'; why = '载具热成像挪到 Alt+I' }
  @{ n = 'key.superbwarfare.release_decoy'; v = 'key.keyboard.b:ALT'; why = '释放诱饵挪到 Alt+B' }
  @{ n = 'key.superbwarfare.unload_passengers'; v = 'key.keyboard.u:ALT'; why = 'U 键留给法术轮盘' }
  @{ n = 'key.epicysm.settings'; v = 'key.keyboard.e:ALT'; why = '与载具配置（Alt+O）冲突' }
  @{ n = 'key.structurize.move_up'; v = 'key.keyboard.page.up'; why = '结构挪到 PageUp（原小键盘）' }
  @{ n = 'key.structurize.move_down'; v = 'key.keyboard.page.down'; why = '结构挪到 PageDown（原小键盘）' }
  @{ n = 'key.epicfight.switch_mode'; v = 'key.keyboard.f'; why = '史诗战斗·战斗/普通模式切换（固定 F，其他键位全部避开 F）' }
)

$bytes = [System.IO.File]::ReadAllBytes($opt)
$hasBom = ($bytes.Length -ge 3 -and $bytes[0] -eq 0xEF -and $bytes[1] -eq 0xBB -and $bytes[2] -eq 0xBF)
$lines = [System.IO.File]::ReadAllLines($opt, [System.Text.Encoding]::UTF8)

$report = New-Object System.Collections.ArrayList
$hit = 0
foreach ($c in $changes) {
  $prefix = 'key_' + $c.n + ':'
  $found = $false
  for ($i = 0; $i -lt $lines.Count; $i++) {
    if ($lines[$i].StartsWith($prefix)) {
      $old = $lines[$i]
      $new = $prefix + $c.v
      if ($old -ne $new) {
        $lines[$i] = $new
        [void]$report.Add([pscustomobject]@{ 键位 = $c.n; 旧 = $old.Substring($prefix.Length); 新 = $c.v; 原因 = $c.why })
        $hit++
      }
      $found = $true
      break
    }
  }
  if (-not $found) { Write-Host ("[!] options.txt 里没有 " + $c.n + "（模组可能未加载，跳过）") -ForegroundColor Yellow }
}

if ($DryRun) {
  Write-Host '=== 试运行（未写入）==='
  $report | Format-Table -AutoSize | Out-String -Width 200 | Write-Host
  Write-Host ("将要改动 " + $hit + " 条")
  exit 0
}

$stamp = Get-Date -Format 'yyyyMMdd_HHmmss'
Copy-Item $opt ($opt + '.bak-' + $stamp) -Force
$enc = New-Object System.Text.UTF8Encoding($hasBom)
[System.IO.File]::WriteAllText($opt, ($lines -join "`r`n"), $enc)

Write-Host '=== 键位已统一 ==='
$report | Format-Table -AutoSize | Out-String -Width 200 | Write-Host
Write-Host ("改动 " + $hit + " 条；备份：options.txt.bak-" + $stamp)
Write-Host ''
Write-Host '重要键位：'
Write-Host '  左键 射击/攻击    右键 开镜/切倍率/格挡    R 换弹    V 近战    Ctrl+V 趴下'
Write-Host '  B 开火模式    K 技能界面    G 特殊技/锁定    F 切武器形态'
Write-Host '  载具：X 交互/上车   H 引擎   N 射击模式   Alt+F 自由视角   Alt+D 编辑模式   Alt+I 热成像'
Write-Host '  枪械：H 检视   O 交互/装弹匣   Alt+N 变焦   Alt+T 枪械配置   Alt+R 卸弹'
Write-Host '  面板：Alt+V 村庄   Alt+G 护卫   Alt+M 信息   Alt+O 载具配置   Alt+E EpicYSM 设置'
Write-Host '  其它：Alt+C 下女仆   Alt+L 光影开关   Alt+; 装备模式'
Write-Host ''
Write-Host '想自己改键：游戏内 选项→控制→按键绑定 直接改；启动器只会修正上面这些冲突项，其余按键不会被覆盖。'
