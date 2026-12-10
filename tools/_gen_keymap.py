# -*- coding: utf-8 -*-
"""生成统一键位所需的三个产物：
1) launch-game.ps1 里的启动前键位修正块（幂等）
2) tools/统一键位.ps1（手动一键修正 + 速查）
3) 键位说明.md（给玩家/朋友的说明与自定义流程）
"""
import io, os, re

ROOT = r"C:\Users\belfry\workspaceRE\mc-anime"

# name -> (new binding, 原因)
MAP = [
    # ---------- 解除占用：极少用、或纯干扰 ----------
    ("key.saveToolbarActivator", "key.keyboard.unknown", "快捷栏保存，几乎不用，C 键让给载具"),
    ("key.loadToolbarActivator", "key.keyboard.unknown", "快捷栏读取，几乎不用，X 键让给载具交互"),
    ("key.epicfight.show_tooltip", "key.keyboard.unknown", "Shift 上挂着提示，蹲跳/载具时很吵"),
    ("key.mekanism.details", "key.keyboard.unknown", "Shift 的装备详情面板，几乎不用"),
    ("key.mekanism.description", "key.keyboard.unknown", "Shift+N 的物品说明，几乎不用"),
    ("key.rimulib.cutscenes", "key.keyboard.unknown", "过场系统，极少用，且占方向键"),
    ("key.rimulib.skill_menu", "key.keyboard.unknown", "技能菜单，极少用，且占方向键"),
    ("key.touhou_little_maid.stt_chat.desc", "key.keyboard.unknown", "女仆语音聊天占左键，误触严重"),
    ("key.maid_weapon.danmaku", "key.keyboard.unknown", "女仆弹幕占中键，几乎不用"),
    ("key.superbwarfare.mark", "key.keyboard.unknown", "载具标记占中键，几乎不用"),
    ("key.superbwarfare.loiter_config", "key.keyboard.unknown", "载具游荡配置，极少用"),
    ("key.superbwarfare.disconnect_towing", "key.keyboard.unknown", "解除拖车，极少用，Y 键让给法术"),
    ("key.touhou_maid_affection.kiss_carried_maid", "key.keyboard.unknown", "与趴下（Ctrl+V）冲突"),
    ("key.touhou_maid_affection.kiss_targeted_maid", "key.keyboard.unknown", "与趴下（Ctrl+V）冲突"),
    ("key.touhou_maid_affection.lap_pillow_angle_lock", "key.keyboard.unknown", "膝枕角度锁，几乎不用"),
    ("key.maidmarriage.pet_head", "key.keyboard.unknown", "与 EpicFight 配置（Alt+K）冲突"),
    ("iris.keybind.shaderPackSelection", "key.keyboard.unknown", "光影是次要功能，极少切换光影包，直接解除"),
    ("key.superbwarfare.config", "key.keyboard.o:ALT", "载具配置保持 Alt+O"),
    # ---------- 挪到 Alt 组合 ----------
    ("key.millenaire.villages", "key.keyboard.v:ALT", "V 键四重绑定：村庄界面会打断近战"),
    ("key.millenaire.escorts", "key.keyboard.g:ALT", "G 键与特殊技冲突"),
    ("key.millenaire.info_panel", "key.keyboard.m:ALT", "M 键与结构镜像/战术地图冲突"),
    ("key.superbwarfare.free_camera", "key.keyboard.comma:ALT", "F 是史诗战斗的战斗/普通模式切换，任何含 F 的组合都会误切模式 → 自由视角挪到 Alt+,"),
    ("key.touhou_little_maid.dismount.desc", "key.keyboard.c:ALT", "从女仆抱持中下来挪到 Alt+C"),
    ("key.tacz.inspect.desc", "key.keyboard.h", "持械时必需：检视（H 键归还，载具引擎挪到 Alt+H）"),
    ("key.tacz.interact.desc", "key.keyboard.o", "持械时必需：枪械交互/装弹匣（O 键归还）"),
    ("key.fcp.engine_toggle", "key.keyboard.h:ALT", "H 键让给枪械检视，载具引擎挪到 Alt+H"),
    ("key.superbwarfare.edit_mode", "key.keyboard.d:ALT", "载具编辑模式挪到 Alt+D"),
    ("key.tacz.zoom.desc", "key.keyboard.n:ALT", "N 键与载具射击模式冲突"),
    ("key.mekanism.mode", "key.keyboard.semicolon:ALT", "装备模式切换挪到 Alt+;"),
    ("iris.keybind.toggleShaders", "key.keyboard.unknown", "光影是次要功能；且 Alt+L 与原版成就界面冲突，直接解除（要开光影进视频设置）"),
    ("key.superbwarfare.active_thermal_imaging", "key.keyboard.i:ALT", "载具热成像挪到 Alt+I"),
    ("key.superbwarfare.release_decoy", "key.keyboard.b:ALT", "释放诱饵挪到 Alt+B"),
    ("key.superbwarfare.unload_passengers", "key.keyboard.u:ALT", "U 键留给法术轮盘"),
    ("key.epicysm.settings", "key.keyboard.e:ALT", "与载具配置（Alt+O）冲突"),
    # ---------- 保持/归位 ----------
    ("key.structurize.move_up", "key.keyboard.page.up", "结构挪到 PageUp（原小键盘）"),
    ("key.structurize.move_down", "key.keyboard.page.down", "结构挪到 PageDown（原小键盘）"),
]

# 史诗战斗的「战斗/普通模式切换」固定为 F：F 不能出现在任何组合里，
# 否则按 Alt+F 这类组合会顺带触发 F，直接退出战斗模式。
MAP.append(("key.epicfight.switch_mode", "key.keyboard.f", "史诗战斗·战斗/普通模式切换（固定 F，其他键位全部避开 F）"))

def _guard_no_f(rows):
    bad = []
    for name, val, why in rows:
        if name == 'key.epicfight.switch_mode':
            continue
        if not val or val.endswith('unknown'):
            continue
        key = val.split(':')[0]
        mods = val.split(':')[1:]
        total = key + ''.join(mods)
        if 'f' in total.lower() or 'F' in mods:
            bad.append((name, val))
    return bad

_BAD = _guard_no_f(MAP)
if _BAD:
    raise SystemExit('键位方案里仍有含 F 的绑定（会导致史诗战斗误切模式）：' + repr(_BAD))

MARK_A = "# ---- 统一键位（战斗键优先，面板/设置类移到 Alt+，极少用的直接解除）----"

def ps_hashtable():
    out = []
    for name, val, why in MAP:
        out.append(f"    '{name}' = '{val}'")
    return "\n".join(out)

launcher_block = f"""{MARK_A}
# 幂等：只有当 options.txt 里的绑定和方案不一致时才改写；改前备份 options.txt.bak
$KEYMAP = @{{
{ps_hashtable()}
}}
try {{
    $opt = Join-Path $mc 'options.txt'
    if (Test-Path $opt) {{
        $lines = [System.IO.File]::ReadAllLines($opt, [System.Text.Encoding]::UTF8)
        $out = New-Object System.Collections.Generic.List[string]
        $changed = $false
        $fixed = 0
        foreach ($l in $lines) {{
            if ($l -match '^key_Scene') {{
                $out.Add(($l -replace ':(key\\..*)$', ':key.keyboard.unknown')); $changed = $true; continue
            }}
            if ($l -match '^key_key\\.mc_anime\\.') {{ $changed = $true; continue }}
            if ($l -match '^key_key\\.sexmod\\.customize:key\\.keyboard\\.keypad\\.5$') {{
                $out.Add('key_key.sexmod.customize:key.keyboard.unknown'); $changed = $true; continue
            }}
            if ($l -match '^key_(.+?):') {{
                $nm = $Matches[1]
                if ($KEYMAP.ContainsKey($nm)) {{
                    $want = 'key_' + $nm + ':' + $KEYMAP[$nm]
                    if ($l -ne $want) {{ $out.Add($want); $changed = $true; $fixed++; continue }}
                }}
            }}
            $out.Add($l)
        }}
        if ($changed) {{
            Copy-Item $opt ($opt + '.bak') -Force
            [System.IO.File]::WriteAllLines($opt, $out, (New-Object System.Text.UTF8Encoding($false)))
            Write-Host ('[键位] 已统一 ' + $fixed + ' 项：战斗/移动/载具用裸键，面板与设置类移到 Alt+（详见 键位说明.md）。') -ForegroundColor DarkGray
        }}
    }}
}} catch {{
    Write-Host ('[键位] 跳过：' + $_.Exception.Message) -ForegroundColor DarkYellow
}}

"""

# ---- 1) 改 launch-game.ps1 ----
p = os.path.join(ROOT, "launch-game.ps1")
s = io.open(p, encoding="utf-8-sig").read()
if MARK_A in s:
    start = s.index(MARK_A)
elif "# ---- 启动前清理和小键盘键位冲突" in s:
    start = s.index("# ---- 启动前清理和小键盘键位冲突")
else:
    raise SystemExit("launch-game.ps1: 找不到键位块锚点")
end = s.index("# ---- 启动前清理：女仆模型包")
s = s[:start] + launcher_block + s[end:]
io.open(p, "w", encoding="utf-8-sig", newline="\r\n").write(s)
print("launch-game.ps1 patched")

# ---- 2) 重写 tools/统一键位.ps1 ----
rows = "\n".join(
    '  @{ n = \'%s\'; v = \'%s\'; why = \'%s\' }' % (n, v, w) for n, v, w in MAP
)
ps1 = f"""param([switch]$DryRun)

$ErrorActionPreference = 'Stop'
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$root = Split-Path -Parent $here
$opt = Join-Path $root 'game\\.minecraft\\options.txt'

if (-not (Test-Path $opt)) {{ throw "找不到 options.txt：$opt" }}

if ((Get-Process javaw -ErrorAction SilentlyContinue) -and -not $DryRun) {{
  Write-Host '[x] 游戏正在运行，请先完全退出游戏再运行本脚本（否则退出时设置会被覆盖）。' -ForegroundColor Red
  exit 1
}}

$changes = @(
{rows}
)

$bytes = [System.IO.File]::ReadAllBytes($opt)
$hasBom = ($bytes.Length -ge 3 -and $bytes[0] -eq 0xEF -and $bytes[1] -eq 0xBB -and $bytes[2] -eq 0xBF)
$lines = [System.IO.File]::ReadAllLines($opt, [System.Text.Encoding]::UTF8)

$report = New-Object System.Collections.ArrayList
$hit = 0
foreach ($c in $changes) {{
  $prefix = 'key_' + $c.n + ':'
  $found = $false
  for ($i = 0; $i -lt $lines.Count; $i++) {{
    if ($lines[$i].StartsWith($prefix)) {{
      $old = $lines[$i]
      $new = $prefix + $c.v
      if ($old -ne $new) {{
        $lines[$i] = $new
        [void]$report.Add([pscustomobject]@{{ 键位 = $c.n; 旧 = $old.Substring($prefix.Length); 新 = $c.v; 原因 = $c.why }})
        $hit++
      }}
      $found = $true
      break
    }}
  }}
  if (-not $found) {{ Write-Host ("[!] options.txt 里没有 " + $c.n + "（模组可能未加载，跳过）") -ForegroundColor Yellow }}
}}

if ($DryRun) {{
  Write-Host '=== 试运行（未写入）==='
  $report | Format-Table -AutoSize | Out-String -Width 200 | Write-Host
  Write-Host ("将要改动 " + $hit + " 条")
  exit 0
}}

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
"""
io.open(os.path.join(ROOT, "tools", "统一键位.ps1"), "w", encoding="utf-8-sig", newline="\r\n").write(ps1)
print("tools/统一键位.ps1 rewritten")

# ---- 3) 键位说明.md ----
table_rows = "\n".join(
    "| `%s` | `%s` | %s |" % (n.replace("key.", "").replace("iris.", ""), v.replace("key.", "").replace("keyboard.", "").replace("mouse.", "鼠标"), w)
    for n, v, w in MAP
)
md = f"""# 键位说明（重要：更新后按键有变化）

启动器每次启动前会**自动把相互冲突的键位改成下面这套**（只动冲突项，其它按键不会被动）。
已经进过游戏的话，重启一次游戏就会生效；改动前会自动备份为 `options.txt.bak`。

## 战斗 / 移动（裸键，不占用 Alt）
| 操作 | 按键 |
| --- | --- |
| 射击 / 攻击 | 左键 |
| 开镜 / 切倍率 / 格挡 | 右键 |
| 换弹 | R |
| 近战 | V |
| 趴下 | Ctrl+V |
| 开火模式 | B |
| 技能界面 | K |
| 特殊技 / 锁定 | G |
| 切换武器形态 | F |

## 载具（Superb Warfare / FCP）
| 操作 | 按键 |
| --- | --- |
| 上/下车交互 | X |
| 引擎开关 | Alt+H |
| 射击模式切换 | N |
| 自由视角 | Alt+, |
| 编辑模式 | Alt+D |
| 热成像 | Alt+I |
| 释放诱饵 | Alt+B |

## 枪械（TACZ）
| 操作 | 按键 |
| --- | --- |
| 检视 | H |
| 交互 / 装弹匣 | O |
| 变焦 | Alt+N |
| 枪械配置 | Alt+T |
| 卸弹 | Alt+R |

## 面板 / 设置（Alt 组合）
| 操作 | 按键 |
| --- | --- |
| Millénaire 村庄界面 | Alt+V |
| Millénaire 护卫面板 | Alt+G |
| Millénaire 信息面板 | Alt+M |
| 载具配置 | Alt+O |
| EpicYSM 设置 | Alt+E |
| EpicFight 配置 | Alt+K |
| 光影开关 | 已解除（视频设置里开） |
| 光影包选择 | （已解除） |
| 从女仆抱持中下来 | Alt+C |
| 装备模式（Mekanism） | Alt+; |

## 为什么整张表都没有 F

F 是**史诗战斗（EpicFight）的战斗/普通模式切换**。只要一个组合里带 F（比如以前的 Alt+F 载具自由视角），按下它就会顺带触发 F，角色立刻退出战斗模式——战斗中误触非常致命。
所以本包的所有键位都避开了 F，F 单独保留给「切战斗模式」。如果你自己改键，也请避开 F。

## 被解除的键（用不到、或抢了常用键）
{chr(10).join('- `%s`：%s' % (n.replace('key.', ''), w) for n, v, w in MAP if v == 'key.keyboard.unknown')}

## 自定义流程
1. 游戏内 **选项 → 控制 → 按键绑定** 里直接改，改完立即生效。
2. 启动器只会强制上面这些「冲突项」，你自己改的其它键不会被覆盖。
3. 如果某项又被改回去（因为模组默认值冲突），说明它在上面这张表里——需要改的话告诉我，我把它从自动修正表里去掉。
4. 想一次性恢复成这套统一方案：**完全退出游戏**后双击 `统一键位.bat`（或运行 `tools\\统一键位.ps1`），脚本会先备份再改。
5. 改坏了想回滚：把 `game\\.minecraft\\options.txt.bak` 覆盖回 `options.txt` 即可。
"""
io.open(os.path.join(ROOT, "键位说明.md"), "w", encoding="utf-8-sig", newline="\r\n").write(md)
print("键位说明.md written")
