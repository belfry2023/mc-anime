// priority: 20
// ============================================================
//  mc-anime 主线剧情《潮汐协议》 v1
//  纯 KubeJS 实现：章节推进 / NPC 对话（可点击选项）/ 目标判定 /
//  演出（标题·音效·粒子·镜头抖动近似）/ 三阶段终局 BOSS
//  状态全部存在玩家 persistentData：mkStoryStage / mkFlag_<id> / mkObjStep
// ============================================================

var MK_STORY = {
  bossTag: 'mk_tide_witch',
  npcTag: 'mk_story_npc',
  // ---------- 章节 ----------
  chapters: [
    {
      id: 'ch1',
      title: '第一章 · 灯塔的第四盏灯',
      briefing: '潮水退了，礁石上留下黑色的盐。哨站的灯只剩三盏还亮着。',
      npc: '米拉',
      npcLine: '队长米拉：新来的？先别问，把塔顶那盏灯点起来——它灭了三天，潮就高了三尺。',
      steps: [
        { type: 'talk', node: 'mira_intro', text: '和队长米拉说话' },
        { type: 'light', text: '点亮灯塔顶层的四盏海晶灯（拿着火把走过去就行）', n: 4 },
        { type: 'kill', tag: 'mk_tide', n: 8, text: '击退爬上礁石的潮汐眷属' },
        { type: 'talk', node: 'mira_report', text: '回哨站向米拉复命' }
      ],
      reward: { item: 'minecraft:lantern', n: 8, xp: 30, title: '§b哨站的灯，重新亮了。' }
    },
    {
      id: 'ch2',
      title: '第二章 · 失踪的呼号',
      briefing: '三个呼号消失在同一个夜里。珍妮说，它们的信标还在发讯号，只是没人听得见。',
      npc: '珍妮',
      npcLine: '工程师珍妮：呼号不是消失了，是被“调音”了。带三块残骸回来，我给你做一支听得见的罗盘。',
      steps: [
        { type: 'talk', node: 'jenny_intro', text: '找工程师珍妮接任务' },
        { type: 'reach', loc: 'beaconA', r: 12, text: '到北面礁滩的 1 号信标残骸（罗盘指南针会指过去）' },
        { type: 'reach', loc: 'beaconB', r: 12, text: '到西面沉船的 2 号信标残骸' },
        { type: 'reach', loc: 'beaconC', r: 12, text: '到东面海蚀洞的 3 号信标残骸' },
        { type: 'collect', item: 'minecraft:prismarine_shard', n: 12, text: '收集 12 块海晶碎片（潮汐眷属会掉）' },
        { type: 'talk', node: 'jenny_build', text: '把材料交给珍妮' }
      ],
      reward: { item: 'minecraft:heart_of_the_sea', n: 1, xp: 60, title: '§b你听见了海底的心跳。' }
    },
    {
      id: 'ch3',
      title: '第三章 · 深渊的回声',
      briefing: '罗盘指向更深处。那里的水不冷，只是很安静。',
      npc: '无名执事',
      npcLine: '执事：你带着灯来，还是带着火来？在这儿，两者没有区别。',
      steps: [
        { type: 'talk', node: 'deacon_intro', text: '在海底遗迹和“无名执事”对话' },
        { type: 'choice', node: 'deacon_choice', text: '做出选择：净化，还是共鸣？（会影响终局）' },
        { type: 'kill', tag: 'mk_deep', n: 10, text: '击退遗迹守卫' },
        { type: 'talk', node: 'deacon_after', text: '回到执事面前' }
      ],
      reward: { item: 'minecraft:nautilus_shell', n: 3, xp: 90, title: '§b你听见了一个名字，但听不懂。' }
    },
    {
      id: 'ch4',
      title: '第四章 · 女仆们的心',
      briefing: '凛把三枚旧徽章放在桌上。“她们比我们更早来到这里。”',
      npc: '凛',
      npcLine: '女仆长凛：想带人下去，就得先让她们愿意跟着你。三件事，三个人。',
      steps: [
        { type: 'talk', node: 'rin_intro', text: '和女仆长凛说话' },
        { type: 'kill', tag: 'mk_nightmare', n: 6, text: '帮圣女清理夜里的梦魇' },
        { type: 'collect', item: 'minecraft:cake', n: 3, text: '帮笨蛋狐狸准备三块蛋糕' },
        { type: 'reach', loc: 'garden', r: 10, text: '替魔法女仆去旧花园看看（她说那里有东西在等她）' },
        { type: 'talk', node: 'rin_bond', text: '回去找凛，接受誓约' }
      ],
      reward: { item: 'minecraft:amethyst_shard', n: 6, xp: 120, title: '§d她们记住了你的名字。' }
    },
    {
      id: 'ch5',
      title: '终章 · 星之魔女的第四夜',
      briefing: '第四夜没有潮。整片海像屏住呼吸。她在等你。',
      npc: '星之魔女',
      npcLine: '魔女：你把灯带来了。……那你应该知道，灯是用来找东西的，也会把东西引来。',
      steps: [
        { type: 'talk', node: 'witch_intro', text: '走到海心，面对星之魔女' },
        { type: 'boss', text: '击败星之魔女（三阶段；她会在半血时召唤潮汐）', gate: { item: 'minecraft:nether_star', n: 1, label: '誓约之证' } },
        { type: 'talk', node: 'witch_end', text: '听她把话说完' }
      ],
      reward: { item: 'minecraft:enchanted_book', n: 1, xp: 300, title: '§6潮汐协议，终止。' }
    }
  ],
  // ---------- 对话节点 ----------
  nodes: {
    mira_intro: {
      who: '米拉',
      lines: ['灯油是省不下来的。','三天前，守灯的人没了，只剩一盏还在转。','你去点灯，我给你看着后面。'],
      options: [
        { text: '这不就是海雾？', next: 'mira_branch_a' },
        { text: '我去点灯。', next: 'mira_branch_b' }
      ]
    },
    mira_branch_a: {
      who: '米拉',
      lines: ['海雾不会把盐烧黑。','你要是害怕，就记住：潮水里追你的东西，怕灯，也怕火。'],
      options: [{ text: '明白了。', act: 'startCh1' }]
    },
    mira_branch_b: {
      who: '米拉',
      lines: ['好。塔在哨站北面，第四盏在最上面。','点亮四盏，就算你入队了。'],
      options: [{ text: '（出发）', act: 'startCh1' }]
    },
    mira_report: {
      who: '米拉',
      lines: ['四盏都亮了。……行，你比我上一个副手靠谱。','听着：昨夜失踪了三个呼号。珍妮在机房，去找她。'],
      options: [{ text: '（去找珍妮）', act: 'doneCh1' }]
    },
    jenny_intro: {
      who: '珍妮',
      lines: ['我听见了。三个信标还在响，只是频率不对。','北礁滩、西沉船、东海蚀洞——三块残骸，带回来我就能调出可见的波段。'],
      options: [
        { text: '它们是被谁调的？', next: 'jenny_branch' },
        { text: '这就去。', act: 'startCh2' }
      ]
    },
    jenny_branch: {
      who: '珍妮',
      lines: ['不知道。但调音需要有人在水下待很久。','……人待不了那么久。所以我才害怕。'],
      options: [{ text: '（出发）', act: 'startCh2' }]
    },
    jenny_build: {
      who: '珍妮',
      lines: ['残骸接上了。看，罗盘在转——它在指一个方向，不是北方。','拿好。还有，别一个人下去。'],
      options: [{ text: '（收下潮汐罗盘）', act: 'doneCh2' }]
    },
    deacon_intro: {
      who: '无名执事',
      lines: ['你带着灯来，还是带着火来？在这儿，两者没有区别。','下面那东西不恨人。它只是想把声音还回去。'],
      options: [
        { text: '它是什么？', next: 'deacon_branch' },
        { text: '我要下去。', next: 'deacon_choice' }
      ]
    },
    deacon_branch: {
      who: '无名执事',
      lines: ['一个被取走声音的合唱。','你们把灯点起来，它就开始找你们了。'],
      options: [{ text: '……', next: 'deacon_choice' }]
    },
    deacon_choice: {
      who: '无名执事',
      lines: ['选择吧。净化它，还是和它共鸣。','两条路都能走到她面前，只是你带走的东西不一样。'],
      options: [
        { text: '净化。让海安静下来。', act: 'choicePurify' },
        { text: '共鸣。把声音还回去。', act: 'choiceResonate' }
      ]
    },
    deacon_after: {
      who: '无名执事',
      lines: ['去吧。她在第四夜等你。','记住：她不是敌人，她只是先来了一步。'],
      options: [{ text: '（回到哨站）', act: 'doneCh3' }]
    },
    rin_intro: {
      who: '凛',
      lines: ['你要带人下海。','先证明你值得她们跟。三件事：圣女的梦、狐狸的蛋糕、还有那孩子一直想回的花园。'],
      options: [
        { text: '她们为什么不自己来？', next: 'rin_branch' },
        { text: '我去办。', act: 'startCh4' }
      ]
    },
    rin_branch: {
      who: '凛',
      lines: ['因为她们怕被留在岸上。','你把事情办完，她们就知道你不会。'],
      options: [{ text: '（出发）', act: 'startCh4' }]
    },
    rin_bond: {
      who: '凛',
      lines: ['三件都办完了。……她们愿意。','把手伸出来。这不是命令，是誓约。'],
      options: [{ text: '（接受誓约）', act: 'doneCh4' }]
    },
    witch_intro: {
      who: '星之魔女',
      lines: ['你把灯带来了。','灯是用来找东西的，也会把东西引来。','……你听见了吗？海在数你的心跳。'],
      options: [
        { text: '（拔武器）', act: 'startCh5' },
        { text: '我不是来杀你的。', next: 'witch_branch' }
      ]
    },
    witch_branch: {
      who: '星之魔女',
      lines: ['那你来做什么？把它带回去？','……不。你也是被引来的。','那就让我看看，你能不能活着离开第四夜。'],
      options: [{ text: '（拔武器）', act: 'startCh5' }]
    },
    witch_end: {
      who: '星之魔女',
      lines: ['……原来灯灭的时候，海才听得见人说话。','协议终止了。','下次涨潮，你还会点灯吗？'],
      options: [{ text: '（会）', act: 'doneCh5' }]
    }
  }
}

// ---------------- 工具 ----------------
var MKComp = Java.loadClass('net.minecraft.network.chat.Component')
var MKClick = Java.loadClass('net.minecraft.network.chat.ClickEvent')
var MKAction = Java.loadClass('net.minecraft.network.chat.ClickEvent$Action')
var MKStyle = Java.loadClass('net.minecraft.network.chat.Style')
var MKTextColor = Java.loadClass('net.minecraft.network.chat.TextColor')

function mkStory(p) {
  var d = p.persistentData
  var stage = d.getInt('mkStoryStage')
  return { d: d, stage: stage,
    chapter: stage < MK_STORY.chapters.length ? MK_STORY.chapters[stage] : null,
    step: d.getInt('mkObjStep') }
}
function mkFlag(p, id) { return p.persistentData.getBoolean('mkFlag_' + id) }
function mkSetFlag(p, id) { p.persistentData.putBoolean('mkFlag_' + id, true) }

function mkClickLine(p, text, cmd, hover, color) {
  try {
    var c = MKComp.literal(text)
    var st = MKStyle.EMPTY.withClickEvent(new MKClick(MKAction.RUN_COMMAND, cmd))
    if (color) st = st.withColor(MKTextColor.parseColor(color))
    c.setStyle(st)
    p.sendSystemMessage(c)
  } catch (err) {
    p.tell(text + '  ' + cmd)
  }
}
function mkSay(p, text, color) {
  p.tell((color ? color : '') + text)
}
function mkTitle(p, title, sub) {
  var s = p.server
  s.runCommandSilent('title ' + p.username + ' times 8 50 20')
  s.runCommandSilent('title ' + p.username + ' subtitle {"text":' + JSON.stringify(sub || '') + ',"color":"gray"}')
  s.runCommandSilent('title ' + p.username + ' title {"text":' + JSON.stringify(title || '') + ',"color":"gold","bold":true}')
}
function mkSound(p, id, vol, pitch) {
  var x = Math.floor(p.x), y = Math.floor(p.y), z = Math.floor(p.z)
  p.server.runCommandSilent('playsound ' + id + ' master ' + p.username + ' ' + x + ' ' + y + ' ' + z + ' ' + (vol || 1) + ' ' + (pitch || 1))
}

// ---------------- 延时队列（演出用） ----------------
var mkQueue = []
function mkLater(server, ticks, fn) { mkQueue.push({ at: server.tickCount + ticks, fn: fn }) }
function mkQueueTick(server) {
  if (mkQueue.length === 0) return
  var now = server.tickCount
  for (var i = mkQueue.length - 1; i >= 0; i--) {
    if (mkQueue[i].at <= now) {
      var job = mkQueue[i]
      mkQueue.splice(i, 1)
      try { job.fn() } catch (err) { console.error('[MKSTORY] queued job failed: ' + err) }
    }
  }
}

// ---------------- 章节的「世界可见变化」 ----------------
function mkChapterFx(p, chId) {
  var s = p.server
  var dim = p.level.dimension
  if (chId === 'ch1') {
    s.runCommandSilent('time set 12000')
    s.runCommandSilent('weather clear 6000')
    s.runCommandSilent('playsound minecraft:block.beacon.deactivate master ' + p.username + ' ~ ~ ~ 1 0.8')
  } else if (chId === 'ch2') {
    s.runCommandSilent('weather rain 4000')
    s.runCommandSilent('time set 14000')
    s.runCommandSilent('playsound minecraft:weather.rain.enter master ' + p.username + ' ~ ~ ~ 1 1')
  } else if (chId === 'ch3') {
    s.runCommandSilent('effect give ' + p.username + ' minecraft:water_breathing 1200 0 true')
    s.runCommandSilent('effect give ' + p.username + ' minecraft:night_vision 600 0 true')
    s.runCommandSilent('playsound minecraft:ambient.underwater.enter master ' + p.username + ' ~ ~ ~ 1 1')
    s.runCommandSilent('particle minecraft:bubble_column_up ' + Math.floor(p.x) + ' ' + Math.floor(p.y + 1) + ' ' + Math.floor(p.z) + ' 1 1 1 0.02 40 normal')
  } else if (chId === 'ch4') {
    s.runCommandSilent('time set 6000')
    s.runCommandSilent('weather clear 8000')
    s.runCommandSilent('particle minecraft:cherry_leaves ' + Math.floor(p.x) + ' ' + Math.floor(p.y + 2) + ' ' + Math.floor(p.z) + ' 3 2 3 0.01 80 normal')
    s.runCommandSilent('playsound minecraft:music.overworld.flower_forest master ' + p.username + ' ~ ~ ~ 0.7 1')
  } else if (chId === 'ch5') {
    s.runCommandSilent('time set 18000')
    s.runCommandSilent('weather clear 20000')
    s.runCommandSilent('stopsound ' + p.username + ' music')
    s.runCommandSilent('effect give ' + p.username + ' minecraft:darkness 8 0 true')
  }
}

// ---------------- 目标 HUD（actionbar） ----------------
function mkHud(p) {
  var s = mkStory(p)
  if (!s.chapter) return
  var step = s.chapter.steps[s.step]
  if (!step) return
  var d = p.persistentData
  var prog = ''
  if (step.type === 'kill') prog = ' §7' + Math.min(d.getInt('mkKillCount_' + step.tag), step.n) + '/' + step.n
  else if (step.type === 'light') prog = ' §7' + Math.min(d.getInt('mkLitCount'), step.n) + '/' + step.n
  else if (step.type === 'collect') prog = ' §7' + Math.min(mkCountItem(p, step.item), step.n) + '/' + step.n
  p.server.runCommandSilent('title ' + p.username + ' actionbar {"text":' + JSON.stringify('§e▸ ' + step.text + prog) + ',"color":"yellow"}')
}

// ---------------- 物证门禁 ----------------
function mkHasItem(p, itemId, n) { return mkCountItem(p, itemId) >= (n || 1) }
function mkGateCheck(p, step) {
  if (!step || !step.gate) return true
  if (mkHasItem(p, step.gate.item, step.gate.n)) return true
  mkSay(p, '§c还差一件东西：§f' + step.gate.label + ' §7（' + (step.gate.n || 1) + ' 个 ' + step.gate.item + '）')
  return false
}

// ---------------- 章节推进 ----------------
function mkStoryStage(p, n) {
  p.persistentData.putInt('mkStoryStage', n)
  p.persistentData.putInt('mkObjStep', 0)
}
function mkStoryStart(p) {
  var s = mkStory(p)
  if (!s.chapter) { mkSay(p, '§6主线已完结。想重来：/mkstory reset'); return }
  mkTitle(p, s.chapter.title, s.chapter.briefing)
  mkSound(p, 'minecraft:ui.toast.challenge_complete', 1, 1)
  mkChapterFx(p, s.chapter.id)
  mkSay(p, '§7' + s.chapter.briefing)
  mkSay(p, '§6目标 · §f' + mkStepText(s.chapter, 0))
}
function mkStepText(ch, i) {
  if (!ch || i >= ch.steps.length) return '（本章已完成）'
  return ch.steps[i].text
}

function mkAdvanceStep(p) {
  var s = mkStory(p)
  if (!s.chapter) return
  var next = s.step + 1
  p.persistentData.putInt('mkObjStep', next)
  if (next >= s.chapter.steps.length) {
    mkCompleteChapter(p)
  } else {
    mkSound(p, 'minecraft:entity.experience_orb.pickup', 1, 1.6)
    mkSay(p, '§a✔ 目标完成 · §f' + mkStepText(s.chapter, next))
  }
}

function mkCompleteChapter(p) {
  var s = mkStory(p)
  var ch = s.chapter
  if (!ch) return
  var r = ch.reward || {}
  if (r.item) p.server.runCommandSilent('give ' + p.username + ' ' + r.item + ' ' + (r.n || 1))
  if (r.xp) p.server.runCommandSilent('xp add ' + p.username + ' ' + r.xp + ' points')
  mkTitle(p, '章节完成', r.title || ch.title)
  mkSound(p, 'minecraft:ui.toast.challenge_complete', 1, 0.8)
  p.server.runCommandSilent('particle minecraft:totem_of_undying ~ ~1 ~ 0.6 1 0.6 0.2 60 normal')
  mkStoryStage(p, s.stage + 1)
  var ns = mkStory(p)
  if (ns.chapter) mkChapterFx(p, ns.chapter.id)
  if (!ns.chapter) {
    mkSay(p, '§6§l主线《潮汐协议》完结。感谢你陪她们走完这四夜。')
    return
  }
  mkSay(p, '§e—— 新的章节 ——')
  mkSay(p, '§6' + ns.chapter.title + ' §7· ' + ns.chapter.briefing)
  mkSay(p, '§7提示：' + ns.chapter.npcLine)
  mkSay(p, '§a输入 /mkstory 查看目标')
}

// ---------------- NPC ----------------
function mkStoryNpc(level, x, y, z, name, model, tag) {
  try {
    var e = level.createEntity('touhou_little_maid:maid')
    e.setPos(x, y, z)
    e.setCustomName(MKComp.literal('§d' + name))
    e.setCustomNameVisible(true)
    e.setPersistenceRequired()
    e.setNoAi(true)
    if (tag) e.tags.add(tag)
    e.tags.add(MK_STORY.npcTag)
    e.setModelId(model || 'contract_fox:fox_black')
    level.addFreshEntity(e)
    return e
  } catch (err) { console.error('[MKSTORY] spawn npc failed: ' + err); return null }
}

function mkFindNpc(p, tag, range) {
  var best = null, bestD = (range || 10) * (range || 10)
  var list = p.level.getAllEntities()
  for (var i = 0; i < list.length; i++) {
    var e = list[i]
    if (!e.tags || !e.tags.contains(tag)) continue
    var d = (e.x - p.x) * (e.x - p.x) + (e.z - p.z) * (e.z - p.z)
    if (d < bestD) { bestD = d; best = e }
  }
  return best
}

// ---------------- 对话 ----------------
function mkTalk(p, nodeId, chapterTag) {
  var node = MK_STORY.nodes[nodeId]
  if (!node) { mkSay(p, '§c（这里没有人说话。）'); return }
  p.persistentData.putString('mkStoryNode', JSON.stringify({ id: nodeId, ch: chapterTag || '' }))
  mkSay(p, '§8— — — — — — — — — —')
  mkSay(p, '§d' + node.who + '§7：')
  for (var i = 0; i < node.lines.length; i++) mkSay(p, '§f  ' + node.lines[i])
  var opts = node.options || []
  for (var j = 0; j < opts.length; j++) {
    mkClickLine(p, '  §e[' + (j + 1) + '] ' + opts[j].text, '/mkstory pick ' + (j + 1), '点击选择', null)
  }
  mkSound(p, 'minecraft:entity.villager.ambient', 0.6, 1.1)
}

function mkPick(p, idx) {
  var raw = p.persistentData.getString('mkStoryNode')
  if (!raw) { mkSay(p, '§7（现在没有在对话。）'); return }
  var st
  try { st = JSON.parse(raw) } catch (err) { return }
  var node = MK_STORY.nodes[st.id]
  if (!node) return
  var opt = (node.options || [])[idx - 1]
  if (!opt) { mkSay(p, '§7（没有这个选项。）'); return }
  p.persistentData.putString('mkStoryNode', '')
  mkSay(p, '§7你：' + opt.text)
  if (opt.act) { mkAct(p, opt.act); return }
  if (opt.next) { mkTalk(p, opt.next, st.ch); return }
  mkSay(p, '§7……')
}

function mkAct(p, act) {
  switch (act) {
    case 'startCh1': mkMarkTalked(p, 'mira_intro'); break
    case 'startCh2': mkMarkTalked(p, 'jenny_intro'); break
    case 'startCh3': mkMarkTalked(p, 'deacon_intro'); break
    case 'startCh4': mkMarkTalked(p, 'rin_intro'); break
    case 'startCh5': mkStartBoss(p); break
    case 'doneCh1': mkMarkTalked(p, 'mira_report'); break
    case 'doneCh2': mkMarkTalked(p, 'jenny_build'); break
    case 'doneCh3': mkMarkTalked(p, 'deacon_after'); break
    case 'doneCh4':
      mkSetFlag(p, 'bond')
      p.server.runCommandSilent('give ' + p.username + ' minecraft:nether_star 1')
      p.tell('§d你得到了一枚「誓约之证」（下界之星）。终局需要它。')
      mkMarkTalked(p, 'rin_bond')
      break
    case 'doneCh5': mkMarkTalked(p, 'witch_end'); break
    case 'choicePurify': mkSetFlag(p, 'path_purify'); mkSay(p, '§b（你选择了净化。）'); mkAdvanceStep(p); break
    case 'choiceResonate': mkSetFlag(p, 'path_resonate'); mkSay(p, '§d（你选择了共鸣。）'); mkAdvanceStep(p); break
    default: mkSay(p, '§7……')
  }
}

// 对话目标：只有当“该说的对话节点”被完成时才推进
function mkMarkTalked(p, nodeId) {
  var s = mkStory(p)
  if (!s.chapter) return
  var step = s.chapter.steps[s.step]
  if (!step) return
  if (step.type === 'talk' && step.node === nodeId) {
    mkAdvanceStep(p)
  } else if (step.type === 'choice') {
    mkAdvanceStep(p)
  } else {
    mkSay(p, '§7（他还不想说这些，先把眼前的事办完。）')
  }
}

// ---------------- 目标判定 ----------------
function mkLoc(p, key) {
  var d = p.persistentData
  if (!d.getBoolean('mkLoc_' + key)) return null
  return { x: d.getDouble('mkLocX_' + key), y: d.getDouble('mkLocY_' + key), z: d.getDouble('mkLocZ_' + key) }
}
function mkSetLoc(p, key, x, y, z) {
  var d = p.persistentData
  d.putBoolean('mkLoc_' + key, true)
  d.putDouble('mkLocX_' + key, x); d.putDouble('mkLocY_' + key, y); d.putDouble('mkLocZ_' + key, z)
  var dim = String(p.level.dimension)
  var auto = {
    beaconA: '北面礁滩 · 1 号信标',
    beaconB: '西面沉船 · 2 号信标',
    beaconC: '东面海蚀洞 · 3 号信标',
    garden: '旧花园'
  }
  p.server.runCommandSilent('give ' + p.username + ' minecraft:compass{LodestonePos:{X:' + Math.floor(x) + ',Y:' + Math.floor(y) + ',Z:' + Math.floor(z) + '},LodestoneDimension:"' + dim + '",LodestoneTracked:0b,display:{Name:' + JSON.stringify('{"text":"' + (auto[key] || key) + '","color":"aqua"}') + '}} 1')
  mkSay(p, '§b[罗盘] §f' + (auto[key] || key) + ' §7已记录到你的指南针（' + Math.floor(x) + ' ' + Math.floor(y) + ' ' + Math.floor(z) + '）')
}

function mkCheckObjective(p) {
  var s = mkStory(p)
  if (!s.chapter) return
  var step = s.chapter.steps[s.step]
  if (!step) return
  var d = p.persistentData

  if (step.type === 'talk' || step.type === 'choice') return // 由对话推进

  if (step.type === 'reach') {
    var loc = mkLoc(p, step.loc)
    if (!loc) { mkAutoLoc(p, step.loc); return }
    var dx = p.x - loc.x, dy = p.y - loc.y, dz = p.z - loc.z
    if (dx * dx + dy * dy + dz * dz <= (step.r || 10) * (step.r || 10)) {
      mkSetFlag(p, 'reached_' + step.loc)
      mkSound(p, 'minecraft:block.beacon.activate', 1, 1.4)
      mkAdvanceStep(p)
    }
    return
  }

  if (step.type === 'collect') {
    var need = step.n || 1
    var have = mkCountItem(p, step.item)
    if (have >= need) {
      mkSay(p, '§a✔ 材料齐了（' + have + '/' + need + '）')
      mkAdvanceStep(p)
    }
    return
  }

  if (step.type === 'kill') {
    var killed = d.getInt('mkKillCount_' + (step.tag || 'any'))
    if (killed >= (step.n || 1)) {
      mkAdvanceStep(p)
    }
    return
  }

  if (step.type === 'light') {
    var lit = d.getInt('mkLitCount')
    if (lit >= (step.n || 4)) mkAdvanceStep(p)
    return
  }

  if (step.type === 'boss') {
    if (p.persistentData.getBoolean('mkFlag_bossDown')) mkAdvanceStep(p)
    return
  }
}

function mkCountItem(p, itemId) {
  var inv = p.inventory
  if (inv) {
    var n = 0
    try {
      for (var i = 0; i < inv.getSlots(); i++) {
        var st = inv.getStackInSlot(i)
        if (!st.isEmpty() && String(st.item.id) === itemId) n += st.count
      }
      return n
    } catch (e) { }
  }
  return 0
}

function mkAutoLoc(p, key) {
  // 本章没记录过坐标时，按玩家当前位置做偏移自动布置（首次进入该步骤时）
  var off = { beaconA: [0, -120], beaconB: [-110, 0], beaconC: [100, 30], garden: [70, -70] }
  var o = off[key] || [0, 0]
  mkSetLoc(p, key, p.x + o[0], p.y + 2, p.z + o[1])
}

// ---------------- 击杀统计 ----------------
EntityEvents.death(event => {
  var e = event.entity
  var src = event.source
  var killer = src ? src.player : null
  if (!killer || !e || !e.tags) return
  var isTide = e.tags.contains('mk_tide') || e.type == 'minecraft:drowned'
  var isDeep = e.tags.contains('mk_deep') || e.type == 'minecraft:guardian'
  var isNight = e.tags.contains('mk_nightmare') || e.type == 'minecraft:phantom'
  if (isTide) addKill(killer, 'mk_tide', isTide)
  if (isDeep) addKill(killer, 'mk_deep', true)
  if (isNight) addKill(killer, 'mk_nightmare', true)
  if (e.tags.contains(MK_STORY.bossTag)) {
    killer.persistentData.putBoolean('mkFlag_bossDown', true)
    killer.server.runCommandSilent('bossbar remove mkstory:witch')
    killer.tell('§6§l星之魔女倒下了。海面安静得像一张纸。')
  }
})

function addKill(p, tag, ok) {
  if (!ok) return
  var d = p.persistentData
  var n = d.getInt('mkKillCount_' + tag) + 1
  d.putInt('mkKillCount_' + tag, n)
  var s = mkStory(p)
  if (s.chapter) {
    var step = s.chapter.steps[s.step]
    if (step && step.type === 'kill' && step.tag === tag) {
      p.tell('§7[' + tag + '] ' + Math.min(n, step.n) + '/' + step.n)
    }
  }
}

// ---------------- 点灯目标（潮汐关卡 1）----------------
BlockEvents.rightClicked(event => {
  var p = event.player
  var b = event.block
  if (!p || !b) return
  var s = mkStory(p)
  if (!s.chapter || s.chapter.id !== 'ch1') return
  var step = s.chapter.steps[s.step]
  if (!step || step.type !== 'light') return
  var id = String(b.id)
  if (id !== 'minecraft:sea_lantern' && id !== 'minecraft:lantern') return
  var d = p.persistentData
  var n = d.getInt('mkLitCount') + 1
  d.putInt('mkLitCount', n)
  p.server.runCommandSilent('playsound minecraft:block.beacon.activate master ' + p.username + ' ~ ~ ~ 1 1.2')
  p.server.runCommandSilent('particle minecraft:end_rod ' + Math.floor(b.x) + ' ' + Math.floor(b.y + 1) + ' ' + Math.floor(b.z) + ' 0.3 0.3 0.3 0.05 12 normal')
  p.tell('§b灯 ' + Math.min(n, step.n) + '/' + step.n)
})

// ---------------- 终局 BOSS ----------------
function mkStartBoss(p) {
  if (!mkFlag(p, 'bond')) {
    mkSay(p, '§c你还没有和她们立下誓约。先完成第四章（/mkstory）。')
    return
  }
  var server0 = p.server
  var level = p.level
  // —— Boss 前静场：10 秒，只留独白与心跳 ——
  server0.runCommandSilent('stopsound ' + p.username + ' music')
  server0.runCommandSilent('time set 18000')
  server0.runCommandSilent('weather clear 20000')
  mkTitle(p, '§8第四夜', '海面安静得像一张纸。')
  mkSound(p, 'minecraft:ambient.cave', 0.5, 0.6)
  var lines = ['……灯很亮。', '可惜照不到自己。', '你听见了吗？海在数你的心跳。']
  for (var li = 0; li < lines.length; li++) {
    (function (msg, delay) {
      mkLater(server0, delay, function () {
        p.tell('§7星之魔女：' + msg)
        mkSound(p, 'minecraft:entity.warden.heartbeat', 0.8, 1)
        p.server.runCommandSilent('particle minecraft:soul_fire_flame ' + Math.floor(p.x) + ' ' + Math.floor(p.y + 1) + ' ' + Math.floor(p.z) + ' 2 1 2 0.01 20 normal')
      })
    })(lines[li], 40 + li * 50)
  }
  mkLater(server0, 200, function () { mkSpawnWitch(p) })
  mkSay(p, '§8（她在等你先动手。）')
}

function mkSpawnWitch(p) {
  var level = p.level
  var bx = p.x + 14, by = p.y + 1, bz = p.z
  for (var cx0 = (bx - 8) >> 4; cx0 <= (bx + 8) >> 4; cx0++) for (var cz0 = (bz - 8) >> 4; cz0 <= (bz + 8) >> 4; cz0++) level.getChunk(cx0, cz0)
  var boss = level.createEntity('touhou_little_maid:maid')
  boss.setPos(bx, by, bz)
  boss.setCustomName(MKComp.literal('§c§l星之魔女 · 第四夜'))
  boss.setCustomNameVisible(true)
  boss.setPersistenceRequired()
  boss.tags.add(MK_STORY.bossTag)
  boss.setModelId('geckolib:winefox_magical')
  level.addFreshEntity(boss)
  try {
    boss.getAttribute('minecraft:generic.max_health').setBaseValue(900)
    boss.setHealth(900)
    boss.getAttribute('minecraft:generic.attack_damage').setBaseValue(18)
    boss.getAttribute('minecraft:generic.movement_speed').setBaseValue(0.32)
    boss.getAttribute('minecraft:generic.knockback_resistance').setBaseValue(1)
    boss.getAttribute('minecraft:generic.armor').setBaseValue(12)
  } catch (e) { }

  var s = p.server
  s.runCommandSilent('bossbar add mkstory:witch {"text":"星之魔女 · 第四夜","color":"red","bold":true}')
  s.runCommandSilent('bossbar set mkstory:witch max 900')
  s.runCommandSilent('bossbar set mkstory:witch value 900')
  s.runCommandSilent('bossbar set mkstory:witch players @a')
  mkTitle(p, '§c第四夜', '海在数你的心跳。')
  mkSound(p, 'minecraft:entity.wither.spawn', 1, 0.7)
  p.server.persistentData.putLong('mkBossStart', p.server.tickCount)
  p.tell('§c【机制】她半血时会召唤潮汐；血量归零才算结束。')

  mkTellAfter(p, 40, '§7星之魔女：灯很亮。可惜照不到自己。')
}

function mkTellAfter(p, ticks, msg) {
  // 简单延时（用 server 的 tick 队列不可用，这里退化为一次性提示）
  p.tell(msg)
}

// BOSS 三阶段：每 20 tick 维护
ServerEvents.tick(event => {
  var server = event.server
  var t = server.tickCount

  // 玩家目标判定（每 20 tick）
  mkQueueTick(server)

  if (t % 20 === 0) {
    var players = server.players
    for (var i = 0; i < players.length; i++) {
      var p = players[i]
      try { mkCheckObjective(p) } catch (err) { }
    }
    mkTideSpawner(server, t)
    mkBossTick(server, t)
  }

  if (t % 40 === 0) {
    var hp = server.players
    for (var hi = 0; hi < hp.length; hi++) {
      try { mkHud(hp[hi]) } catch (e) { }
    }
  }

  // 灯塔四灯进度提示
  if (t % 100 === 0) {
    var ps = server.players
    for (var k = 0; k < ps.length; k++) {
      var q = ps[k]
      var s = mkStory(q)
      if (!s.chapter) continue
      var st = s.chapter.steps[s.step]
      if (st && (st.type === 'kill' || st.type === 'light')) {
        var d = q.persistentData
        var cur = st.type === 'light' ? d.getInt('mkLitCount') : d.getInt('mkKillCount_' + st.tag)
        if (cur > 0 && cur < st.n) q.tell('§8[目标] ' + st.text + ' §7' + cur + '/' + st.n)
      }
    }
  }
})

function mkTideSpawner(server, t) {
  if (t % 200 !== 0) return
  var players = server.players
  for (var i = 0; i < players.length; i++) {
    var p = players[i]
    var s = mkStory(p)
    if (!s.chapter) continue
    var step = s.chapter.steps[s.step]
    if (!step) continue
    var wantTide = step.type === 'kill' && step.tag === 'mk_tide'
    if (!wantTide) continue
    var d = p.persistentData
    if (d.getInt('mkKillCount_mk_tide') >= (step.n || 8)) continue
    var level = p.level
    var made = 0
    for (var j = 0; j < 3; j++) {
      try {
        var ang = Math.random() * Math.PI * 2
        var r = 16 + Math.random() * 10
        var x = Math.floor(p.x + Math.cos(ang) * r)
        var z = Math.floor(p.z + Math.sin(ang) * r)
        var y = Math.floor(p.y)
        var type = ['minecraft:drowned', 'minecraft:husk', 'minecraft:zombie'][Math.floor(Math.random() * 3)]
        var e = level.createEntity(type)
        e.setPos(x, y + 1, z)
        e.tags.add('mk_tide')
        e.setPersistenceRequired()
        level.addFreshEntity(e)
        made++
      } catch (err) { }
    }
    if (made) p.tell('§5潮水送来了 ' + made + ' 个东西。')
  }
}

function mkBossTick(server, t) {
  if (t % 20 !== 0) return
  var list = []
  var levels = server.getAllLevels()
  var it = levels.iterator()
  while (it.hasNext()) {
    var lv = it.next()
    var all = lv.getAllEntities()
    for (var i = 0; i < all.length; i++) {
      var e = all[i]
      if (e.tags && e.tags.contains(MK_STORY.bossTag) && e.isAlive()) list.push(e)
    }
  }
  if (list.length === 0) return
  var boss = list[0]
  var hp = boss.health
  var max = boss.getAttribute('minecraft:generic.max_health').getValue()
  server.runCommandSilent('bossbar set mkstory:witch value ' + Math.max(0, Math.floor(hp)))
  var ratio = hp / max

  // 阶段 2：半血召唤潮汐
  if (ratio <= 0.5 && !boss.persistentData.getBoolean('mkPhase2')) {
    boss.persistentData.putBoolean('mkPhase2', true)
    var p0 = boss.level.getNearestPlayer(boss, 40)
    server.runCommandSilent('execute at ' + boss.uuid + ' run particle minecraft:explosion_emitter ~ ~1 ~ 0.4 0.4 0.4 0.1 30 normal')
    server.runCommandSilent('execute at ' + boss.uuid + ' run playsound minecraft:entity.wither.spawn hostile @a ~ ~ ~ 1 1.2')
    if (p0) {
      p0.tell('§c【阶段二】退潮了——她在把海叫回来。')
      for (var i2 = 0; i2 < 4; i2++) {
        try {
          var a = Math.random() * 6.28, rr = 8
          var e2 = boss.level.createEntity('minecraft:drowned')
          e2.setPos(boss.x + Math.cos(a) * rr, boss.y, boss.z + Math.sin(a) * rr)
          e2.tags.add('mk_tide'); e2.tags.add('mk_deep')
          boss.level.addFreshEntity(e2)
        } catch (err2) { }
      }
    }
  }
  // 阶段 3：30% 起自愈减半攻击更凶
  if (ratio <= 0.3 && !boss.persistentData.getBoolean('mkPhase3')) {
    boss.persistentData.putBoolean('mkPhase3', true)
    try {
      boss.getAttribute('minecraft:generic.attack_damage').setBaseValue(26)
      boss.getAttribute('minecraft:generic.movement_speed').setBaseValue(0.40)
    } catch (e3) { }
    var p1 = boss.level.getNearestPlayer(boss, 40)
    if (p1) p1.tell('§4【阶段三】别让她碰到你的名字。')
    server.runCommandSilent('execute at ' + boss.uuid + ' run particle minecraft:soul_fire_flame ~ ~1 ~ 1 1 1 0.05 80 normal')
  }
}

// ---------------- 命令 ----------------
ServerEvents.commandRegistry(event => {
  var C = event.commands
  var L = C.literal
  var IntArg = Java.loadClass('com.mojang.brigadier.arguments.IntegerArgumentType')
  var StrArg = Java.loadClass('com.mojang.brigadier.arguments.StringArgumentType')

  function status(p) {
    var s = mkStory(p)
    if (!s.chapter) { p.tell('§6主线《潮汐协议》：§a已完结'); return 1 }
    p.tell('§6§l主线《潮汐协议》 §7· ' + s.chapter.title)
    p.tell('§7' + s.chapter.briefing)
    p.tell('§e当前目标 §f' + mkStepText(s.chapter, s.step) + ' §8(' + (s.step + 1) + '/' + s.chapter.steps.length + ')')
    var path = mkFlag(p, 'path_purify') ? '§b净化' : (mkFlag(p, 'path_resonate') ? '§d共鸣' : '§7未选择')
    p.tell('§7你的道路：' + path)
    p.tell('§8/mkstory next <n> 跳章节 | /mkstory npc 摆放 NPC | /mkstory reset 重置')
    return 1
  }

  var root = L('mkstory')
    .executes(function (ctx) { return status(ctx.source.playerOrException) })
    .then(L('status').executes(function (ctx) { return status(ctx.source.playerOrException) }))
    .then(L('npc').executes(function (ctx) {
      var p = ctx.source.playerOrException
      var s = mkStory(p)
      var lv = p.level
      // 按当前章节摆放一组 NPC（哨站）
      var base = { x: Math.floor(p.x), y: Math.floor(p.y), z: Math.floor(p.z) }
      mkStoryNpc(lv, base.x + 3, base.y, base.z, '米拉', 'geckolib:winefox_saint', 'mk_npc_mira')
      mkStoryNpc(lv, base.x + 5, base.y, base.z + 1, '珍妮', 'contract_fox:fox_white', 'mk_npc_jenny')
      mkStoryNpc(lv, base.x + 7, base.y, base.z - 2, '凛', 'geckolib:sta', 'mk_npc_rin')
      p.tell('§a哨站 NPC 已摆好（米拉 / 珍妮 / 凛），右键对话用 /mkstory talk <名字拼音>')
      return 1
    }))
    .then(L('talk').executes(function (ctx) { return playTalk(ctx.source.playerOrException, 'auto') }))
    .then(C.argument('node', StrArg.word()).executes(function (ctx) {
      return playTalk(ctx.source.playerOrException, ctx.getArgument('node', Java.loadClass('java.lang.String')))
    }))
    .then(L('pick').then(C.argument('n', IntArg.integer(1, 9)).executes(function (ctx) {
      var n = ctx.getArgument('n', Java.loadClass('java.lang.Integer'))
      mkPick(ctx.source.playerOrException, n)
      return 1
    })))
    .then(L('start').executes(function (ctx) { mkStoryStage(ctx.source.playerOrException, 0); mkStoryStart(ctx.source.playerOrException); return 1 }))
    .then(L('next').then(C.argument('n', IntArg.integer(0, 9)).executes(function (ctx) {
      var n = ctx.getArgument('n', Java.loadClass('java.lang.Integer'))
      var p = ctx.source.playerOrException
      mkStoryStage(p, n); mkStoryStart(p); return 1
    })))
    .then(L('reset').executes(function (ctx) { mkStoryStage(ctx.source.playerOrException, 0); ctx.source.playerOrException.tell('§e主线已重置到第一章。'); return 1 }))
    .then(L('boss').executes(function (ctx) { mkStartBoss(ctx.source.playerOrException); return 1 }))
    .then(L('where').executes(function (ctx) {
      var p = ctx.source.playerOrException
      var keys = ['beaconA', 'beaconB', 'beaconC', 'garden']
      for (var i = 0; i < keys.length; i++) {
        var loc = mkLoc(p, keys[i])
        p.tell('§8' + keys[i] + ' → ' + (loc ? (Math.floor(loc.x) + ' ' + Math.floor(loc.y) + ' ' + Math.floor(loc.z)) : '未记录'))
      }
      return 1
    }))
  event.register(root)
})

function playTalk(p, node) {
  var s = mkStory(p)
  if (!s.chapter) { p.tell('§7（主线已完结。）'); return 0 }
  var step = s.chapter.steps[s.step]
  if (node === 'auto') {
    if (step && step.type === 'talk') { mkTalk(p, step.node, s.chapter.id); return 1 }
    if (step && step.type === 'choice') { mkTalk(p, step.node, s.chapter.id); return 1 }
    // 否则给当前章节的入口对话
    var entry = { ch1: 'mira_intro', ch2: 'jenny_intro', ch3: 'deacon_intro', ch4: 'rin_intro', ch5: 'witch_intro' }[s.chapter.id]
    mkTalk(p, entry, s.chapter.id)
    return 1
  }
  mkTalk(p, node, s.chapter.id)
  return 1
}
