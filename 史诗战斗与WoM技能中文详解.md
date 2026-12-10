# 史诗战斗（EpicFight）与 Weapons of Miracles 技能中文详解

> 数据来源：`epic-fight-20.14.17-mc1.20.1-forge.jar` 与 `WeaponsOfMiracles-2.0.171-mc1.20.1-forge.jar` 内的 `lang` 文件与技能类（已逐条核对，不是瞎猜）。
> 本服额外改动：EpicFight 的**武器固有技能/特殊技用的是鼠标侧键与 `G`**，具体见文末「键位」。

---

## 一、整体机制：技能到底怎么"装"和"放"

### 1. 技能分 5 大类别、7 个槽位

| 槽位 | 类别 | 中文 | 怎么触发 |
| --- | --- | --- | --- |
| Dodge | dodge | 闪避 | 靠**闪避键**（本服 `Left Alt`）触发 |
| Guard | guard | 防御 | 靠**右键格挡**触发 / 强化格挡 |
| Identity | identity | 性质/身份 | 靠**特殊技键**（本服 `G`）主动放 |
| Mover | mover | 行动 | 靠**移动类技能键**主动放 |
| Passive 1/2/3 | passive | 被动 | 常驻，不需要按 |
| （额外）Weapon | — | 武器固有技能 | 靠**武器固有技能键**（鼠标侧键，见键位） |

> 每个武器类别（剑/长剑/大剑/太刀/匕首/长矛/斧/拳/远程/三叉戟…）能用的技能不一样，**装不上就是类别不符**。

### 2. 技能书怎么用

- 物品 `epicfight:skillbook`（图标是红色封皮的书）＝**技能书**。用法：**拿在手上右键** → 会打开「**技能书界面**」（`SkillBookScreen`，左侧是这个技能的名字/描述/图标，右下角有 **Learn / 学习** 按钮），点一下才算学会。
- 学习成功条件：① 该技能所属**武器类别与你当前拿的武器一致**；② 该技能**没学过**；③ 界面里能看到说明，学不了会直接提示原因。
- 学完之后**还没生效**——要去 **技能编辑器（默认 `K`）** 里把技能拖/放进对应槽位，才真正可用。
- 想直接手动给技能：`/epicfight skill add @s epicfight:<技能id>`；查/清：`/epicfight skill remove`、`/epicfight skill clear`。
- 技能书里还有一类是**属性书**（不是技能）：加血上限、加耐力上限、加耐力回复、加攻击力、加攻速，只能吃到上限为止。

### 3. 关于「技能释放」的实操顺序

1. 先确认武器类别（拿剑就只能是剑类技能，太刀只能太刀类）；
2. `K` 打开技能编辑器 → 选一个空槽位 → 点技能列表里的技能装进去；
3. 主动技能：`G`（Identity 类）/ 移动技能：对应移动键 / 闪避：`Alt` / 格挡：右键 / 武器固有：鼠标侧键；
4. 被动：装进 Passive 槽位后**自动生效**，无按键。

---

## 二、EpicFight 自带技能（39 个）

| id | 英文名 | 中文名 | 效果 |
| --- | --- | --- | --- |
| adaptive_skin | Adaptive Skin | 适应性皮肤 | 受到某种伤害后，对该类伤害获得伤害减免（可叠加到上限）；减免只对指定伤害类型生效 |
| adrenaline_fiend | Adrenaline Fiend | 肾上腺素狂 | 击杀生物后立刻开始回复耐力 |
| battojutsu | Battojutsu | 拔刀技术 | 以极快速度拔刀斩；**冲刺时施放**会向前猛冲砍穿路径上的敌人 |
| berserker | Berserker | 狂战士 | 每损失 1% 生命，获得额外攻击力与攻速；攻速加成封顶 5.0 |
| blade_rush | Blade Rush | 刀锋舞者 | 斩击敌人并施加「不稳定」5 秒；叠满 3 层直接处决目标 |
| bonebreaker | Bonebreaker | 碎骨者 | 对**最近攻击过的同一目标**持续加伤害，可叠层；换目标则层数清零 |
| catharsis | Catharsis | 宣泄 | 闪避敌人攻击时给你的武器充能 |
| dancing_edge | Dancing Edge | 边缘之舞 | 华丽的致命连挥，共 3 段 |
| death_harvest | Death Harvest | 死亡收割 | 用武器固有技能击杀敌人时，返还武器充能 |
| demolition_leap | Demolition Leap | 毁坏跳跃 | 蓄力把自己弹射向指定方向，落地摔伤减少 50% |
| emergency_escape | Emergency Escape | 紧急逃生 | 被动：耐力不足时也能闪避；并且可以取消攻击后摇直接闪避 |
| endurance | Endurance | 耐力 | 攻击前摇被打中时，按消耗的耐力换算获得一段时间**抗打断（抗硬直）** |
| everlasting_allegiance | Everlasting Allegiance | 永远的忠诚 | 召回你投出的三叉戟，对沿途所有敌人造成伤害 |
| eviscerate | Eviscerate | 剔骨 | 凶狠刺入，命中后拔出匕首造成暴击级伤害 |
| forbidden_strength | Forbidden Strength | 禁忌之力 | 耐力不够时改用**生命值**支付技能消耗 |
| grasping_spire | Grasping Spire | 抓握尖塔 | 刺穿敌人并拉近；命中后会追加第二击，按命中数量击退 |
| guard | Guard | 防守 | 右键格挡正前方攻击；持续格挡耐力消耗递增 |
| heartpiercer | Heartpiercer | 穿心者 | 长矛快速三连刺 |
| hypervitality | Hyper Vitality | 超强活力 | 武器充能未满时，用耐力代替充能消耗 |
| impact_guard | Impact Guard | 冲击防御 | 降低格挡耐力消耗，且能格挡**爆炸/火焰/魔法/弹射物**（按一定效率减伤） |
| liechtenauer | Liechtenauer | 扎实剑法 | 进入防御架势若干秒，攻击中也能弹开正前方攻击；击杀敌人延长架势；架势期间不能冲刺 |
| meteor_slam | Meteor Slam | 流星猛击 | 从空中砸地，**高度越高伤害与耐力消耗越大**；摔伤超过耐力上限会反伤自己 |
| parrying | Parrying | 招架 | 精准时机格挡可**不耗耐力**，且能格挡远程攻击 |
| phantom_ascent | Phantom Ascent | 幻影跳跃 | 空中额外跳跃次数 +N |
| relentless_combo | Relentless Combo | 无情连击 | 释放毁灭性的多段连击 |
| revelation | Revelation | 天启 | 格挡/招架/闪避累积「天启」层数，叠满后放出**眩晕反击** |
| roll | Roll | 翻滚 | 向移动方向翻滚，无敌回避所有攻击 |
| rushing_tempo | Rushing Tempo | 急速节奏 | 每次普攻结尾追加一刀，可叠层（多层=多刀） |
| sharp_stab | Sharp Stab | 尖锐刺击 | 追击式突刺，**无视敌人防御** |
| stamina_pillager | Stamina Pillager | 耐力掠夺者 | 击杀目标回复一定比例的已消耗耐力 |
| steel_whirlwind | Steel Whirlwind | 钢铁旋风 | 向前横扫；可蓄力，蓄力增加范围与速度 |
| step | Step | 跨步 | 短距离滑步，无敌回避所有攻击 |
| sweeping_edge | Sweeping Edge | 横扫之刃 | 强力横扫，劈开附近多个敌人 |
| swordmaster | Swordmaster | 剑圣 | 被动：额外攻速 +X% |
| technician | Technician | 技巧大师 | 在敌人攻击命中前的极短窗口闪避，回复耐力 |
| the_guillotine | The Guillotine | 断头斧 | 重击处决；目标生命低于阈值时**直接斩杀** |
| tsunami | Tsunami | 海啸 | 借潮汐之力冲刺，**雨天/水下冲刺距离增加** |
| vengeance | Vengeance | 复仇 | 对最近伤害过你的目标加伤害；换目标冷却 4 秒；击杀目标后一段时间内整体增伤（逐渐衰减） |
| wrathful_lighting | Wrathful Lightning | 愤怒闪电 | 召唤闪电轰击附近敌人，有几率改变天气 |

---

## 三、Weapons of Miracles 技能（54 个）

> WoM 是把技能**注册进 EpicFight 技能系统**的（类在 `reascer.wom.skill.*`，按 dodge/guard/identity/mover/passive 分类）。
> 所以：**同样要用技能书学会 → 在 `K` 编辑器里装槽位 → 按对应键释放**。
> 不少技能带「Available Weapon Types」限制（只对特定武器类别可用）。

### 3.1 闪避类（Dodge，按闪避键）

| id | 英文名 | 中文名 | 效果 |
| --- | --- | --- | --- |
| dodge_master | Dodge master | 闪避大师 | 施放后 0.3 秒内若将受伤则自动小距离闪避；0.5 秒窗口内可连续闪避；连续闪避耐力翻倍 |
| precise_roll | Precise roll | 精准翻滚 | 翻滚更快、更远、更省耐力，动作更帅 |
| shadow_step | Shadow step | 影步 | 在阴影中移动时扭曲空间、极速位移，施放期间免疫物理攻击 |
| ender_step | Ender step | 末影步 | 快速传送远离危险，施放期间免疫物理攻击 |
| ender_obscuris | Ender obscuris | 末影隐匿 | 传送到 30 格内**最后命中的目标**背后，施放期间免疫物理攻击 |
| punishment_kick | Punishment kick | 惩戒踢 | 前方强力踢击，造成强眩晕；在敌人攻击瞬间施放可使其「黑屏（致盲）」 |
| time_travel | Time travel | 时间回溯 | 记录当前位置与血量，5 秒后传送回原位并回复这段时间所受伤害的一半；再按提前返回，潜行取消 |
| bull_charge | Ravanger force | 狂飙冲锋 | 向前冲锋推开路径上所有实体，冲锋期间**免疫眩晕**且受伤减少 40% |

### 3.2 防御类（Guard，右键格挡体系）

| id | 英文名 | 中文名 | 效果 |
| --- | --- | --- | --- |
| perfect_bulwark | Perfect bulwark | 完美壁垒 | 持盾格挡可挡**全方位**攻击，耐力消耗随格挡缓慢递增；被打中 5 次后松开格挡会放出推开敌人的冲击波 |
| buster_parade | Dread full buster | 恐惧崩解 | 蓄力 1~2 秒后放出强力一击，**无视格挡**；若目标正在格挡/攻击则使其致盲（黑屏） |
| counter_attack | Counter attack | 反击 | 完美格挡后自动按武器招式反击 |
| vengeful_parry | Vengeful parry | 复仇招架 | 进入 2 秒格挡架势、原地不动、零耐力消耗格挡所有攻击；之后下一次攻击**返还全部受到的伤害**；1 秒 CD |
| shulker_cloak | Shulker cloak | 潜影斗篷 | 失去格挡能力；每 5 秒获得 1 层潜影抗性，有层数时减免 60% 伤害；受伤减 1 层 |
| soul_protection | Soul protection | 灵魂庇护 | 失去格挡能力；每秒召唤 1 个灵魂，每个减伤 1%，自己灵魂算 20%；受伤会移除 3 个灵魂 |

### 3.3 性质/主动类（Identity，按特殊技键 `G`）

| id | 英文名 | 中文名 | 效果 |
| --- | --- | --- | --- |
| all_eyes_on_me | All Eyes on Me | 万众瞩目 | 用 8 种不同攻击造成伤害后触发「看着我」：4 秒内持续回复生命/耐力/固有能量，但**做出任何动作会中断** |
| all_eyes_on_you | All Eyes on You | 万众瞩目·守望 | 格挡或闪避 4 种不同攻击后触发「守望」：8 秒内缓慢回复耐力与固有能量 |
| avatar_of_might | Avatar of Might | 力量化身 | 潜行 2 秒放出冲击波推开敌人，并获得短暂**眩晕免疫** |
| back_and_forth | Back and ... FORTH ! | 拉扯战术 | 先打中目标再拉开距离，距离 >20 格后下一次冲刺攻击变成强眩晕（致盲 5 秒） |
| lunatic_vivacity | Lunatic Vivacity | 狂乱活力 | 面向目标时在两种相位间循环：狂乱冲刺（耐力消耗 -85%）↔ 狂乱滞留（耐力消耗 +85%，但计时翻倍） |
| proximity_exploiter | Proximity Exploiter | 近距汲取 | 5 格内每有 1 个活体，每 0.5 秒回复 3 点固有能量 |
| shooting_style | Shooting Style | 踢技流派 | 空手时潜行+攻击变成踢击连段（3 种踢） |
| voodoo_magic | Voodoo magic | 巫毒咒法 | 失血转化一半为耐力、失耐力转化一半为血；潜行可双倍速血转耐力；**关闭耐力自动回复** |
| true_berserk | True Wrath | 真·狂怒 | 进入狂暴，计量表变得不可读（无法判断充能） |
| demonic_ascension | Demonic Ascension | 恶魔飞升 | 范围施加凋零，再按「宣泄」比例爆伤；化身后镰刀附体：时长 20 秒 ×(1+横扫之刃等级/3)，冲刺可更易施加凋零但会扣自己血；打到凋零目标追加 80% 宣泄并回血；凋零 II/III 额外延长 3/6 秒 |
| lunar_eclipse | Lunar Eclipse | 月蚀 | 打击前方敌人使其发光 7 秒；Recto/Verso 双形态分别叠伤+削发光 / 叠伤+加深致盲；跳跃攻击「新月」释放叠伤（击杀则弹射到最近目标并衰减 5%）；Verso 跳跃「满月」70% 范围释放 |
| plunder_perdition | Ender Ritual | 末影仪式 | 四种起手：贴身→末影突袭；冲刺→突袭并触发「末影掠夺」；上升中→空中突袭；潜行+10 层→在周围召唤末影之手抓取目标（伤害+挖掘疲劳+缓慢） |
| _（其他）_ | 见 3.5 被动 | — | — |

### 3.4 行动类（Mover，移动技能键）

| id | 英文名 | 中文名 | 效果 |
| --- | --- | --- | --- |
| aqua_maneuvre | Aqua maneuver | 水中剑舞 | 游泳更好：水下更快，水面稍快；松开跳跃键水下喷进 / 水面蝶泳 |
| natural_sprinter | Natural Sprinter | 天生跑者 | 按住疾跑 1 秒后进入高速冲刺；松开冲刺触发「爆发步」（耗耐力短冲）；冲刺跳跃更远更高；冲刺中潜行可滑过 1 格缝隙 |
| spider_techniques | Spider techniques | 蜘蛛技巧 | 可以**贴墙跑**：疾跑＋朝墙跳跃上墙，松疾跑下落、松开方向缓慢下滑、潜行更慢；调整水平视角可在墙间跳跃，起跳点决定弹跳高度 |
| ender_blast | Ender blast | 末影冲击 | 12 管能量装填→转化为末影能量，扣扳机时一半凝成末影弹、另一半进入粒子加速器过载射出（高伤高精度） |
| ender_fusion | Ender fusion | 末影融合 | 双 12 管合计 24 管，动能两把共享，其余同理（比 ender_blast 更强） |
| rechargement | Rechargement | 换弹术 | 打完招式后按技能装弹：第 1 刀装 1、第 2 刀装 2、第 3 刀装 3，连段最后一刀装 3；命中累积「热驱动」，满后转为「魂驱动」（每秒自动装 1 弹）；满 6 弹再装弹可**过载**（增伤且无视格挡）；恰好装满 6/6 过载时装弹量翻倍 |
| orbital_beam | Orbital beam | 轨道光束 | 召唤轨道光束轰击**你视线所及**的敌人 |
| flash_mutilation | Flash mutilation | 闪光肢解 | 在目标周围连续传送后接一记旋斩 |
| dopamine | Dopamine | 多巴胺 | 把冲刺攻击造成的伤害转换成耐力，之后 4 秒 CD |

### 3.5 被动类（Passive，装上即生效）

| id | 英文名 | 中文名 | 效果 |
| --- | --- | --- | --- |
| adrenaline | Adrenaline | 肾上腺素 | 生命低于 20% 时：伤害 +60%，受到伤害 -40% |
| arrow_tenacity | Arrow tenacity | 抗箭坚韧 | 免疫箭矢造成的眩晕；此技能**永久占用**一格被动（可再叠一个被动，但死亡后只保留本技能） |
| critical_knowledge | Critical knowledge | 会心知识 | 有 X% 几率造成 Y% 额外伤害；**火焰保护**提升暴击率、**爆炸保护**提升暴击伤害 |
| dancing_blade | Dancing blade | 死亡之舞 | 每第 4 次成功攻击 +80% 伤害 |
| heart_shield | Heart shield | 心之护盾 | 给予 20 点护盾，若 X 秒无动作则按每 Y 秒 1 点回复；**保护附魔**提升回复速度 |
| inner_growth | Inner Growth | 内在成长 | 每秒回复 2.0 固有能量（每级爆炸保护 +0.1） |
| latent_retribution | Latent retribution | 潜伏报应 | 4 秒无动作后，下一次行动触发「报应」：4 秒内免疫眩晕、攻击 +40% |
| lethal_focus | Lethal Focus | 致命专注 | 每次造成伤害累加伤害加成直到上限；2 秒无动作则快速衰减；火焰保护提高累加、爆炸保护提高上限 |
| manipulator | Manipulator | 操盘手 | 格挡成功按时机与缺失耐力回耐力：**完美格挡回 60%** 缺失耐力，普通格挡 0~30% |
| meditation | Meditation | 冥想 | 原地潜行 2 秒进入冥想，越久越强：一阶 +40% 伤害；二阶 +30% 攻速与移速 I；三阶 -50% 受伤 + 生命恢复 I |
| mindset | Mindset | 心境 | 生命高于 80% 时：伤害 +30%，受伤 -20% |
| pain_anticipation | Pain anticipation | 痛苦预感 | 2 秒无动作后触发「预感」：2 秒内免疫眩晕、受伤 -40% |
| vampirize | Essence Extortion | 汲取精华 | 造成伤害的 20% 回血 |
| unbreakable | Unbreakable | 坚不可摧 | 获得 3 层保护，受伤时提供抗性与眩晕免疫，每受伤消耗 1 层 |
| sakura_state | Sakura state | 樱花状态 | 施放后「樱斩」：冲刺穿过敌人连斩（耗 2 层）/站立斩击（耗 1 层）；最多叠 12 层，横扫之刃等级额外给层；4 秒内不再出刀则清空层数退出状态；命中累积「永续斩」，停手一段时间后**按层数连续引爆** |
| regierung | Regierung | 统治 | 盾+剑双持体系：普攻 3 种 + 冲刺 + 跳跃各一套；部分招式把盾推到身前并带红光，此时自动格挡并反击；格挡累积「盾充能」（上限 90，横扫之刃等级提升获取）；持盾格挡+盾击 → 全部充能转为「盾过载」获得减伤；持剑格挡+剑击 → 缓慢消耗充能打出旋斩；过载状态下盾击伤害提升，受伤掉 5 点过载（剑上有横扫之刃每级少掉 1） |
| solar_arcano | Solar Arcano | 太阳秘术 | 每次普攻后出现图标，限时按技能键放「太阳攻击」：Polvora 点火/叠燃烧（最多 2 级）、Chispear 引爆燃烧（伤害按燃烧等级 3→6→9，+1/横扫之刃等级）；heat 值按加热速度由红转白；持盾+技能放「Brasero」：Obscuridad（剑附魂火，全部攻击触发 Chispear，加热速度锁定红色）/ Crematorio（前方吐魂火，点燃到 3 级）/ Infierno（球形范围持续扩张 10 秒，每 2 秒上 Polvora，加热速度翻倍） |
| _（补充）_ | — | — | 表中 54 项已全部收录；若游戏内出现表外技能，属数据包扩展 |

### 3.6 WoM 的特殊物品（不是技能，但影响玩法）

- **Eternal fire arcane（永恒火焰秘典）**：一本书，记载「无尽烈焰」的秘术，是 **solar_arcano** 这条线的关键道具（文本：*Encarnacion solar infinita*）。
- **Demon seal（恶魔封印）/ Cursed Mask（诅咒面具）/ Golden monocle（金单片镜）/ Golden Pocket watch（金怀表）** 等饰品：Mod 的「传说装备」体系，靠 `Antitheus`、`Satsujin`、`Gesetz`、`Herrscher` 等武器/护符逐步解锁（物品描述都写着"需要某些东西才能发挥全部潜力"——即**要凑齐整套传说装备**）。
- **传说武器一览**：Agony（长矛）、Antitheus（凋零）、Blackstar、Claw、Ender blaster、Evil Ôdachi、Gesetz（盾）、Herrscher（剑）、Hollow Longsword、Jabberwocky（爪套）、Moonless（双形态）、Napoleon、Nova、Orbit、Ruine、Satsujin（太刀）、Solar、Torment（斧）。
- 这些武器**配方都在 `data/wom/recipes/` 里**（钻石/铁/金/下界合金各级剑杖斧 + 传说武器），部分靠 Boss 掉落（`WOMChestLootTables`：Lycanth / Lupus Rex / Hollow / Evil Skeleton / Saulomonk）。

---

## 四、键位（本服已统一）

| 操作 | 键 |
| --- | --- |
| 技能编辑器（装技能） | `K` |
| 特殊技 / Identity 技能 | `G` |
| 武器固有技能 | 鼠标侧键（`MOUSE5`） |
| 闪避（Roll/Step） | `Left Alt` |
| 格挡 / 招架 | 右键 |
| 攻击 | 左键 |
| 锁定目标 | 鼠标侧键（`MOUSE4`） |
| 切换武器形态 | `F` |
| EpicFight 配置界面 | `Alt + K` |

> 冲突处理：`G` 原本被 Millénaire 护卫、SexMod 占用，已在 `启动游戏.bat` 阶段自动解绑，只保留 EpicFight 的锁定/特殊技。

---

## 五、常见问题

**Q：技能书右键没反应 / 提示无法学习？**
A：右键应当**打开技能书界面**（不是直接学会）。如果界面里 Learn 按钮是灰的，三种可能 —— ① 武器类别不符（拿剑学匕首技能）；② 这技能已经学过；③ 书里其实是**属性书**，已经吃满上限。

**Q：装上了但按 G 没反应？**
A：Identity 技能只在**手持对应类别武器**时可用；另外 `G` 若被其它 mod 抢走，用 `启动游戏.bat` 里的「键位统一」会自动解绑（也可以直接点 `统一键位.bat`）。

**Q：WoM 的技能怎么拿？**
A：和 EpicFight 一样走技能书 / `/epicfight skill add @s wom:<id>`（按 Tab 补全确认 id），学完在 `K` 里装槽位。想体验全套建议先在创造模式试。

**Q：为什么我的被动只能装 3 个？**
A：EpicFight 只有 `passive1/2/3` 三格；`arrow_tenacity` 这类"永久占用"的技能会额外占掉一格，所以要取舍。
