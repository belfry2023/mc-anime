// priority: 20
// ============================================================
//  《潮汐协议》长篇主线 —— 第一至第四幕 + 四结局
//  设计文档见 游戏主线剧情-长篇.md
//  内核：这个世界靠吃掉名字活着。你以为你在点灯，其实你在签收据。
// ============================================================

var MKComp = Java.loadClass('net.minecraft.network.chat.Component')
var MKAttr = Java.loadClass('net.minecraft.world.entity.ai.attributes.Attributes')
var MKClick = Java.loadClass('net.minecraft.network.chat.ClickEvent')
var MKAction = Java.loadClass('net.minecraft.network.chat.ClickEvent$Action')
var MKStyle = Java.loadClass('net.minecraft.network.chat.Style')
var MKTextColor = Java.loadClass('net.minecraft.network.chat.TextColor')

// ---------------- 基础工具 ----------------
// 队伍：所有人都算「队友」（这是给 1~4 人小服写的）
function mkMembers(p) {
  var out = []
  try {
    var list = p.server.players
    for (var i = 0; i < list.length; i++) out.push(list[i])
  } catch (e) { }
  if (out.length === 0) out.push(p)
  return out
}

function mkWriteAll(p, key, kind, val) {
  var ms = mkMembers(p)
  for (var i = 0; i < ms.length; i++) {
    try {
      var d = ms[i].persistentData
      if (kind === 'int') d.putInt(key, val)
      else if (kind === 'bool') d.putBoolean(key, val)
      else if (kind === 'str') d.putString(key, val)
      else if (kind === 'long') d.putLong(key, val)
    } catch (e) { }
  }
}

function mkSay(p, text) {
  var ms = mkMembers(p)
  for (var i = 0; i < ms.length; i++) { try { ms[i].tell(text) } catch (e) { } }
}

function mkGiveAll(p, st) {
  var ms = mkMembers(p)
  for (var i = 0; i < ms.length; i++) { try { ms[i].give(st) } catch (e) { } }
}

function mkXpAll(p, n) {
  var ms = mkMembers(p)
  for (var i = 0; i < ms.length; i++) {
    try { ms[i].server.runCommandSilent('xp add ' + ms[i].username + ' ' + n + ' points') } catch (e) { }
  }
}
function mkBox(p, text) { p.tell('§8§m                                        ') ; p.tell(text); p.tell('§8§m                                        ') }

function mkTitle(p, title, sub) {
  var s = p.server
  s.runCommandSilent('title ' + p.username + ' times 8 50 24')
  s.runCommandSilent('title ' + p.username + ' subtitle {"text":' + JSON.stringify(sub || '') + ',"color":"gray"}')
  s.runCommandSilent('title ' + p.username + ' title {"text":' + JSON.stringify(title || '') + ',"color":"gold","bold":true}')
}
function mkSound(p, id, vol, pitch) {
  var x = Math.floor(p.x), y = Math.floor(p.y), z = Math.floor(p.z)
  p.server.runCommandSilent('playsound ' + id + ' master ' + p.username + ' ' + x + ' ' + y + ' ' + z + ' ' + (vol || 1) + ' ' + (pitch || 1))
}
function mkParticle(p, id, n, spread) {
  var x = Math.floor(p.x), y = Math.floor(p.y + 1), z = Math.floor(p.z)
  p.server.runCommandSilent('particle ' + id + ' ' + x + ' ' + y + ' ' + z + ' ' + (spread || 2) + ' ' + (spread || 2) + ' ' + (spread || 2) + ' 0.02 ' + (n || 30) + ' normal')
}

// 延时队列（演出）
var mkQueue = []
function mkLater(server, ticks, fn) { mkQueue.push({ at: server.tickCount + ticks, fn: fn }) }
function mkQueueTick(server) {
  if (mkQueue.length === 0) return
  var now = server.tickCount
  for (var i = mkQueue.length - 1; i >= 0; i--) {
    if (mkQueue[i].at <= now) {
      var job = mkQueue[i]
      mkQueue.splice(i, 1)
      try { job.fn() } catch (err) { console.error('[MKSTORY] job failed: ' + err) }
    }
  }
}

// ---------------- 状态 ----------------
function mkD(p) { return p.persistentData }
function mkStage(p) { return mkD(p).getInt('mkStage') }
function mkStep(p) { return mkD(p).getInt('mkStep') }
function mkSetStage(p, n) { mkWriteAll(p, 'mkStage', 'int', n); mkWriteAll(p, 'mkStep', 'int', 0) }
function mkSetStep(p, n) { mkWriteAll(p, 'mkStep', 'int', n) }
function mkFlag(p, id) { return mkD(p).getBoolean('mkF_' + id) }
function mkSetFlag(p, id) { mkWriteAll(p, 'mkF_' + id, 'bool', true) }
function mkNum(p, key) { return mkD(p).getInt('mkN_' + key) }
function mkAddNum(p, key, n) { mkWriteAll(p, 'mkN_' + key, 'int', mkNum(p, key) + n) }
function mkLoops(p) { return mkD(p).getInt('mkN_loops') }
function mkNextLoop(p) { mkWriteAll(p, 'mkN_loops', 'int', mkLoops(p) + 1) }

// 后加入的玩家：从进度最高的队友那儿把剧情状态整份抄过来
var MK_COOP_INTS = ['mkStage', 'mkStep', 'mkN_lamps', 'mkN_loops', 'mkN_kills_mk_silent', 'mkN_kills_mk_nightmare', 'mkN_sacrificed']
var MK_COOP_BOOLS = ['mkF_autostart', 'mkF_npcPlaced', 'mkF_lampsPlaced', 'mkF_endingsPlaced', 'mkF_mercy', 'mkF_ledger']
var MK_COOP_STRS = ['mkNode', 'mkTalkKey', 'mkPos_lamp0', 'mkPos_lamp1', 'mkPos_lamp2', 'mkPos_lamp3',
  'mkPos_enda', 'mkPos_endb', 'mkPos_endc', 'mkPos_endd']

function mkCoopJoin(p) {
  try {
    var ms = mkMembers(p)
    var best = null
    for (var i = 0; i < ms.length; i++) {
      if (ms[i] === p) continue
      if (!best || mkStage(ms[i]) > mkStage(best)) best = ms[i]
    }
    if (!best || mkStage(best) <= mkStage(p)) return false
    var s = best.persistentData
    var d = p.persistentData
    for (var a = 0; a < MK_COOP_INTS.length; a++) { try { d.putInt(MK_COOP_INTS[a], s.getInt(MK_COOP_INTS[a])) } catch (e1) { } }
    for (var b = 0; b < MK_COOP_BOOLS.length; b++) { try { d.putBoolean(MK_COOP_BOOLS[b], s.getBoolean(MK_COOP_BOOLS[b])) } catch (e2) { } }
    for (var c = 0; c < MK_COOP_STRS.length; c++) { try { d.putString(MK_COOP_STRS[c], s.getString(MK_COOP_STRS[c])) } catch (e3) { } }
    try { d.putLong('mkPickUntil', 0) } catch (e4) { }
    // 中途加入的人：把当前这段对话补播给他（否则只有状态同步、画面一片空白）
    try {
      var nd = String(d.getString('mkNode'))
      if (nd) mkLater(p.server, 60, function () { try { mkShowNodeTo(p, nd) } catch (e9) { } })
    } catch (e8) { }
    var ch = mkChapter(p)
    mkSay(p, '§7' + '（你接上了同伴的进度：' + (ch ? ch.name : '第四夜之后') + '）')
    mkHud(p)
    return true
  } catch (err) { console.error('[MKSTORY] coop join: ' + err) }
  return false
}

// ---------------- 章节定义 ----------------
var MK_CHAPTERS = [
  {
    id: 'ch1', name: '第一幕 · 第四盏灯',
    brief: '§7灯必须亮着。四盏灯，只亮了三盏。',
    steps: [
      { type: 'talk', node: 'ch1_taotao', text: '和灯塔下的老陶说话' },
      { type: 'light', n: 4, text: '把四盏灯点亮（走过去，按 分号 ; 点亮最近的那盏；有鼠标右键也行）' },
      { type: 'kill', n: 4, tag: 'mk_silent', text: '击退缄默的巡礼者' },
      { type: 'talk', node: 'ch1_end', text: '回去找萤复命' }
    ]
  },
  {
    id: 'ch2', name: '第二幕 · 名字簿',
    brief: '§7老陶手里那本簿子，被水泡软了。',
    steps: [
      { type: 'talk', node: 'ch2_book', text: '找老陶要那本名字簿' },
      { type: 'ledger', text: '拿着名字簿：右键=合上簿子；潜行+右键=落笔划掉一个名字' },
      { type: 'talk', node: 'ch2_funeral', text: '去参加老陶的葬礼' }
    ]
  },
  {
    id: 'ch3', name: '第三幕 · 女仆们的账',
    brief: '§7旧花园里有三座坟。第三座没有字。',
    steps: [
      { type: 'talk', node: 'ch3_graves', text: '在旧花园听萤说完' },
      { type: 'talk', node: 'ch3_mira', text: '让米拉开口' },
      { type: 'talk', node: 'ch3_rin', text: '让凛开口' },
      { type: 'kill', n: 6, tag: 'mk_nightmare', text: '清理花园里的梦魇' }
    ]
  },
  {
    id: 'ch4', name: '第四幕 · 昭',
    brief: '§7钟楼里坐着一个和你一模一样的人。',
    steps: [
      { type: 'talk', node: 'ch4_zhao', text: '听昭把话说完' },
      { type: 'boss', text: '打倒星之魔女·陶枝（誓约之证会自动把她招来）', gate: { item: 'minecraft:nether_star', n: 1, label: '誓约之证' } },
      { type: 'ending', text: '走到四块碑前，按 分号 ; 选你站得最近的那一块（右键也行）' }
    ]
  }
]

function mkChapter(p) {
  var i = mkStage(p)
  if (i < 0 || i >= MK_CHAPTERS.length) return null
  return MK_CHAPTERS[i]
}
function mkCurStep(p) {
  var c = mkChapter(p)
  if (!c) return null
  var s = c.steps[mkStep(p)]
  return s || null
}

// ---------------- 可点击选项 ----------------
function mkClick(p, text, cmd) {
  try {
    var c = MKComp.literal(text)
    var st = MKStyle.EMPTY.withClickEvent(new MKClick(MKAction.RUN_COMMAND, cmd))
    st = st.withColor(MKTextColor.parseColor('#f0b060'))
    c.setStyle(st)
    p.sendSystemMessage(c)
  } catch (err) { p.tell(text) }
}

// ---------------- 对话 ----------------
var MK_NODES = {}

MK_NODES['ch1_taotao'] = {
  lines: [
    '§7老陶站在灯塔门口，手里攥着一本湿了的簿子。',
    '§e老陶：§f「灯别点。」',
    '§e你：§f「不点灯，潮水会进村。」',
    '§e老陶：§f「潮水进来只淹死人。灯亮起来，会淹§l名字§r§f。」',
    '§e你：§f「名字有什么好淹的。」',
    '§e老陶：§f（沉默三秒）「……是啊。名字有什么好淹的。」'
  ],
  options: [
    { text: '「你在怕什么？」', next: 'ch1_taotao_2' },
    { text: '（不再问，去点灯）', act: 'startLight' }
  ]
}
MK_NODES['ch1_taotao_2'] = {
  lines: [
    '§e老陶：§f「我怕你点完，会有人不记得自己姓什么。」',
    '§e老陶：§f「也怕……你不记得自己做过什么。」',
    '§7他把簿子往身后藏了藏，让开了路。'
  ],
  options: [{ text: '（去点灯）', act: 'startLight' }]
}
MK_NODES['ch1_end'] = {
  lines: [
    '§7萤蹲在门口剥栗子，剥到手。',
    '§e萤：§f「点完了？」',
    '§e你：§f「点完了。四个人不见了。」',
    '§e萤：§f「哪四个人？」',
    '§7你张嘴，发现自己也说不出他们的名字。',
    '§e萤：§f（把剥好的栗子塞给你）「吃吧。别想了。」'
  ],
  options: [{ text: '（收下栗子）', act: 'finishChapter' }]
}
MK_NODES['ch2_book'] = {
  lines: [
    '§7老陶躺在床上，把簿子推给你。',
    '§e老陶：§f「别翻到最后。」',
    '§7前面是四次潮的账。每页写着「核销 X 人」。',
    '§7最后一页是空的——那是留给你签的。',
    '§e老陶：§f「我签过。第一次潮，我拿全村的名字换村子不被吞。」',
    '§e老陶：§f「他们现在还活着，只是谁也不记得谁。」',
    '§e老陶：§f「你不知道你爹是谁，是因为你爹的名字被我划了。」',
    '§e老陶：§f「你恨我吧。」'
  ],
  options: [
    { text: '「我不恨你。」', act: 'hateNo' },
    { text: '「我恨你。」', act: 'hateYes' }
  ]
}
MK_NODES['ch2_book_no'] = {
  lines: ['§e老陶：§f（笑了一下）「那你会比我签得更快。」'],
  options: [{ text: '（收下簿子）', act: 'getBook' }]
}
MK_NODES['ch2_book_yes'] = {
  lines: ['§e老陶：§f「好。」', '§e老陶：§f「恨能记住人。」'],
  options: [{ text: '（收下簿子）', act: 'getBook' }]
}
MK_NODES['ch2_funeral'] = {
  lines: [
    '§7老陶死在一个很普通的下午。',
    '§7葬礼上村民哭得很大声，§l但没有一个人说出他的名字§r§7。',
    '§7因为他自己的名字，也在簿子里。',
    '§e萤：§f「你哭什么？」',
    '§e你：§f「我不知道。我连他叫什么都不知道。」'
  ],
  options: [{ text: '（把簿子合上）', act: 'finishChapter' }]
}
MK_NODES['ch3_graves'] = {
  lines: [
    '§7旧花园里三座坟。',
    '§7第一座刻着「米拉」，第二座刻着「萤」，第三座没有字。',
    '§e萤：§f「我记不清你的脸，但我记得你剥栗子会剥到手。」',
    '§e萤：§f「你每次忘我一次，我就小一岁。」',
    '§e萤：§f（抬头）「你看，我现在几岁？」'
  ],
  options: [{ text: '（伸手摸她的头）', act: 'afterGraves' }]
}
MK_NODES['ch3_mira'] = {
  lines: [
    '§e米拉：§f「你以为灯是你点的？」',
    '§e米拉：§f「是我把火柴塞进你手里的。」',
    '§e米拉：§f「因为我不忍心再让你自己选一次。」'
  ],
  options: [{ text: '「你是谁？」', next: 'ch3_mira_2' }]
}
MK_NODES['ch3_mira_2'] = {
  lines: [
    '§e米拉：§f「我是上一个你。」',
    '§e米拉：§f「我销毁过第二代女仆——她记得太多。」',
    '§e米拉：§f「你也会销毁我，只是还没到时候。」'
  ],
  options: [{ text: '（沉默）', act: 'afterMira' }]
}
MK_NODES['ch3_rin'] = {
  lines: [
    '§e凛：§f「老师说我学得慢，所以把我从名册上划掉了。」',
    '§e凛：§f「她是为了让我不用上战场。」',
    '§e凛：§f「……她是为了让我不用上战场，对吧？」',
    '§7你知道不是。你什么也没说。'
  ],
  options: [{ text: '（点头）', act: 'afterRin' }]
}
MK_NODES['ch4_zhao'] = {
  lines: [
    '§7钟楼里坐着一个人。他和你长得一模一样。',
    '§e昭：§f「你来得比上一次快。上一次你在第三幕哭了三天。」',
    '§e昭：§f「我试过救它。第一次，我数了数：救它要吃掉五千个名字。」',
    '§e昭：§f「我说，那就吃我的吧。结果它只吃了一口——」',
    '§e昭：§f「它要的不是一个人，是§l所有人的名字被自愿交出§r§f。」',
    '§e昭：§f「于是我发明了灯。让每个人自己按下去。」',
    '§e昭：§f「他们按得可高兴了，因为灯亮的时候，海真的退了。」',
    '§e昭：§f「那是我这辈子听过最响的声音，也是最安静的。」',
    '§e昭：§f「我不劝你。我只想告诉你代价。」',
    '§e昭：§f「钟一响，你的女仆会停机——她们是记忆，记忆不能签名。」'
  ],
  options: [
    { text: '「那就让我签。」', act: 'afterZhao' },
    { text: '「我先杀了她。」', act: 'afterZhao2' }
  ]
}

function mkShowNodeTo(q, id) {
  var node = MK_NODES[id]
  if (!node) { q.tell('§c' + '没有这段对话：' + id); return }
  for (var i = 0; i < node.lines.length; i++) {
    q.tell(node.lines[i])
    if (node.lines[i].indexOf('§7') !== 0 && i > 0) mkSound(q, 'minecraft:entity.villager.ambient', 0.4, 0.9 + i * 0.02)
  }
  if (node.options && node.options.length) {
    q.tell('§8' + '……')
    for (var k = 0; k < node.options.length; k++) {
      mkClick(q, '§7' + '[' + (k + 1) + '] ' + '§f' + node.options[k].text, '/mkpick' + (k + 1))
    }
    q.tell('§8' + '（没有鼠标也能选：直接按数字键 ' + '§f' + '1~' + node.options.length + '§8' + '；两个人都能按，先按的算）')
  }
}

// 剧情对话：同时给队伍里每个在线玩家
function mkShowNode(p, id) {
  var node = MK_NODES[id]
  if (!node) { mkSay(p, '§c' + '没有这段对话：' + id); return }
  mkWriteAll(p, 'mkNode', 'str', id)
  var ms = mkMembers(p)
  for (var i = 0; i < ms.length; i++) { try { mkShowNodeTo(ms[i], id) } catch (e) { } }
  mkExpectPick(p, 1200)
}

function mkExpectPick(p, ticks) {
  try { mkWriteAll(p, 'mkPickUntil', 'long', (p.server.tickCount | 0) + ticks) } catch (e) { }
}

function mkPickOpen(p) {
  var until = 0
  try { until = mkD(p).getLong('mkPickUntil') } catch (e) { until = 0 }
  return until > (p.server.tickCount | 0)
}

function mkPickClear(p) {
  try { mkWriteAll(p, 'mkPickUntil', 'long', 0) } catch (e) { }
}

function mkPick(p, n, force) {
  if (!force && !mkPickOpen(p)) return
  var id = mkD(p).getString('mkNode')
  var node = MK_NODES[id]
  if (!node || !node.options || !node.options[n - 1]) {
    if (force) p.tell('§c没有这个选项。')
    return
  }
  mkPickClear(p)
  var opt = node.options[n - 1]
  if (opt.next) { mkShowNode(p, opt.next); return }
  if (opt.act) { mkAct(p, opt.act); return }
}

// ---------------- 动作 ----------------
function mkAct(p, act) {
  if (act === 'startLight') {
    mkSay(p, '§7灯在灯塔上。四盏，只亮三盏。')
    mkSetStep(p, 1)
    mkPlaceLamps(p)
    mkHud(p)
    return
  }
  if (act === 'finishChapter') { mkFinishChapter(p); return }
  if (act === 'hateNo') { mkSetFlag(p, 'no_hate'); mkShowNode(p, 'ch2_book_no'); return }
  if (act === 'hateYes') { mkSetFlag(p, 'hate'); mkShowNode(p, 'ch2_book_yes'); return }
  if (act === 'getBook') {
    mkGiveBook(p)
    mkSetStep(p, 1)
    mkSay(p, '§7簿子很沉。最后一页是空的。')
    mkSay(p, '§7拿着簿子——§f按 分号 ;§7＝合上簿子（不划）；§fShift + 分号 ;§7＝落笔，划掉离你最近的村民。')
    mkSay(p, '§7（簿子在你物品栏里。没有鼠标也能玩：J / Shift + 分号 ;。）')
    return
  }
  if (act === 'afterGraves') { mkSetStep(p, 1); mkHud(p); return }
  if (act === 'afterMira') { mkSetStep(p, 2); mkHud(p); return }
  if (act === 'afterRin') { mkSetStep(p, 3); mkSpawnNightmares(p); mkHud(p); return }
  if (act === 'afterZhao' || act === 'afterZhao2') {
    mkSetStep(p, 1)
    mkSay(p, '§7钟没有舌头。它响不了。')
    mkSay(p, '§7你把誓约之证握在手里——它开始发烫。')
    mkLater(p.server, 80, function () { mkTrySpawnWitch(p) })
    mkHud(p)
    return
  }
  p.tell('§c未知动作：' + act)
}

// ---------------- 名字簿 ----------------
function mkGiveBook(p) {
  var pages = [
    '{"text":"§l名字簿\\n§r守灯人第五代亲启"}',
    '{"text":"第一次潮\\n核销：全村 312 人\\n签署：陶（村长）"}',
    '{"text":"第二次潮\\n核销：47 人\\n签署：陶"}',
    '{"text":"第三次潮\\n核销：9 人\\n签署：陶"}',
    '{"text":"第四次潮\\n核销：1 人\\n签署：昭"}',
    '{"text":"（此页空白）\\n\\n─────\\n持此簿者可划名。\\n划名者得力量，\\n被划者失其名。"}'
  ]
  try {
    var pag = ''
    for (var i = 0; i < pages.length; i++) pag += (i > 0 ? ',' : '') + JSON.stringify(pages[i])
    p.give(Item.of('minecraft:written_book', '{title:"名字簿",author:"守灯人",pages:[' + pag + ']}'))
    mkSound(p, 'minecraft:item.book.page_turn', 1, 0.9)
  } catch (err) {
    p.give(Item.of('minecraft:book'))
    p.tell('§7（書成册失败，先给了你一本空书。）')
  }
}

// 划名字：给力量，记进账本
// 簿子处理完 → 过几秒自动开演葬礼（不用再走回去找人）
function mkAutoFuneral(p) {
  mkLater(p.server, 100, function () {
    try {
      var st = mkCurStep(p)
      if (!st || st.type !== 'talk' || st.node !== 'ch2_funeral') return
      mkWriteAll(p, 'mkTalkKey', 'str', String(mkStage(p)) + '_' + String(mkStep(p)))
      mkSay(p, '§7（你回到营地的时候，那儿已经围了一圈人。）')
      mkShowNode(p, 'ch2_funeral')
    } catch (err) { console.error('[MKSTORY] funeral: ' + err) }
  })
}

function mkLedger(p, name) {
  var step = mkCurStep(p)
  if (!step || step.type !== 'ledger') { p.tell('§c现在还没有名字簿可以划。'); return }
  if (name === 'none') {
    mkSetFlag(p, 'mercy')
    mkSay(p, '§7你合上簿子，没有落笔。')
    mkSay(p, '§7§o有些债，不签也是要还的。')
    mkSetStep(p, 2)
    mkHud(p)
    mkAutoFuneral(p)
    return
  }
  mkAddNum(p, 'sacrificed', 1)
  mkSetFlag(p, 'sacrificed_' + name)
  mkSay(p, '§5[ 已核销：' + mkNum(p, 'sacrificed') + ' 份 ]')
  p.server.runCommandSilent('effect give ' + p.username + ' minecraft:strength 600 2 true')
  p.server.runCommandSilent('effect give ' + p.username + ' minecraft:absorption 600 2 true')
  mkSound(p, 'minecraft:block.beacon.deactivate', 1, 0.6)
  mkParticle(p, 'minecraft:soul', 40, 1.5)
  mkSay(p, '§7你写下「' + name + '」，然后有一瞬间想不起自己写的是谁。')
  mkSetStep(p, 2)
  mkHud(p)
  mkAutoFuneral(p)
}

// ---------------- 键盘交互（没有鼠标也能玩） ----------------
// 按 分号 ;：当前该做什么就做什么（走近 NPC 说话 / 点亮最近的灯 / 合上簿子 / 右键碑）
// Shift + 分号 ;：潜行版（划名字）
function mkInteract(p) {
  var step = mkCurStep(p)
  if (!step) {
    p.tell('\u00a77（现在没有需要做的事。往前走，看看有没有人在等你。）')
    return
  }
  var sneak = false
  try { sneak = !!p.isShiftKeyDown() } catch (e) { }
  if (step.type === 'talk') { mkAutoTalk(p, true); return }
  if (step.type === 'light') { mkInteractLight(p); return }
  if (step.type === 'ledger') {
    if (!sneak) {
      if (mkHasItem(p, 'minecraft:written_book')) { mkLedger(p, 'none') }
      else { p.tell('\u00a77先拿着那本名字簿（在物品栏里），再按 分号 ;。') }
      return
    }
    var nm = mkEraseNearestName(p)
    if (!nm) { p.tell('\u00a77附近没有可以划掉的名字。') ; return }
    mkLedger(p, nm)
    return
  }
  if (step.type === 'ending') { mkInteractEnding(p); return }
  if (step.type === 'kill') {
    var left = step.n - mkNum(p, 'kills_' + step.tag)
    p.tell('\u00a77还有 ' + left + ' 只没清掉。它们会来找你。')
    return
  }
  if (step.type === 'boss') { p.tell('\u00a77她就在钟楼里。别让她走出钟楼。') ; return }
  p.tell('\u00a77（这一步不需要按键。）')
}

function mkDist2(p, x, y, z) {
  var dx = p.x - x, dy = p.y - y, dz = p.z - z
  return dx * dx + dy * dy + dz * dz
}

// 点亮离玩家最近的、还没点的那盏灯
function mkInteractLight(p) {
  var best = null, bestKey = null, bestD = 1e9
  for (var i = 0; i < 4; i++) {
    var pos = mkGetPos(p, 'lamp' + i)
    if (!pos) continue
    var d = mkDist2(p, pos.x, pos.y, pos.z)
    if (d < bestD) { bestD = d; best = pos; bestKey = 'lamp' + i }
  }
  if (!best) { p.tell('\u00a77四盏灯都已经亮了。') ; return }
  if (bestD > 400) {
    p.tell('\u00a77灯在 ' + Math.round(Math.sqrt(bestD)) + ' 格外。走近一点再按 分号 ;。')
    return
  }
  var dim = String(p.level.dimension)
  p.server.runCommandSilent('execute in ' + dim + ' run setblock ' + best.x + ' ' + best.y + ' ' + best.z + ' minecraft:sea_lantern keep')
  mkD(p).putString('mkPos_' + bestKey, '')
  mkLightUp(p)
}

// 把最近的村民名字划成（ ），返回名字
function mkEraseNearestName(p) {
  var list = p.level.getEntitiesWithin(p.boundingBox.inflate(32))
  for (var i = 0; i < list.length; i++) {
    try {
      if (list[i].type !== 'minecraft:villager') continue
      var cn = list[i].getCustomName()
      var name = cn ? String(cn.getString()) : '\u4e00\u4e2a\u6751\u6c11'
      list[i].setCustomName(MKComp.literal('\uff08 \uff09'))
      list[i].setCustomNameVisible(true)
      return name
    } catch (e) { }
  }
  return null
}

// 右键（或按 分号 ;）四块碑中离你最近的那块
function mkInteractEnding(p) {
  var bestKey = null, bestD = 1e9
  for (var i = 0; i < MK_ENDING_BLOCKS.length; i++) {
    var key = MK_ENDING_BLOCKS[i].key
    var pos = mkGetPos(p, 'end' + key)
    if (!pos) continue
    var d = mkDist2(p, pos.x, pos.y, pos.z)
    if (d < bestD) { bestD = d; bestKey = key }
  }
  if (!bestKey) { p.tell('\u00a77碑还没立起来。') ; return }
  if (bestD > 100) {
    p.tell('\u00a77碑在 ' + Math.round(Math.sqrt(bestD)) + ' 格外。走近一点再按 分号 ;。')
    return
  }
  mkEnding(p, bestKey)
}

// ---------------- 灯 / 缄默者 ----------------
var mkLightCd = {}

function mkLightUp(p) {
  var step = mkCurStep(p)
  if (!step || step.type !== 'light') { p.tell('§7（现在不是点灯的时候。）'); return }
  var now = p.server.tickCount
  if (mkLightCd[p.username] && now - mkLightCd[p.username] < 20) return
  mkLightCd[p.username] = now

  mkAddNum(p, 'lamps', 1)
  var n = mkNum(p, 'lamps')
  p.tell('§5[ 已核销：' + n + ' 份 ]')
  mkSound(p, 'minecraft:block.beacon.activate', 1, 0.8 + n * 0.05)
  mkParticle(p, 'minecraft:end_rod', 30, 1.2)
  mkEraseOneName(p)

  if (n >= step.n) {
    mkSay(p, '§7四盏灯都亮了。村子亮了。村民在欢呼。')
    mkSay(p, '§7……他们欢呼的时候，有四个人的称呼变了。')
    mkSetStep(p, 2)
    mkSpawnSilents(p)
    mkHud(p)
  } else {
    mkHud(p)
  }
}

// 把一个村民头顶的名字换成（ ）
var mkErased = {}
function mkEraseOneName(p) {
  var list = p.level.getEntitiesWithin(p.boundingBox.inflate(48))
  for (var i = 0; i < list.length; i++) {
    var e = list[i]
    try {
      if (e.type !== 'minecraft:villager' && e.type !== 'minecraft:wandering_trader') continue
      var key = String(e.uuid)
      if (mkErased[key]) continue
      mkErased[key] = true
      e.setCustomName(MKComp.literal('（ ）'))
      e.setCustomNameVisible(true)
      return
    } catch (err) { }
  }
}

function mkSpawnAt(level, dim, spec, x, y, z) {
  // spec 形如 'minecraft:zombie {Tags:["mk_silent"]}'；summon 语法要求 NBT 在坐标之后
  try {
    var i = spec.indexOf('{')
    var id = (i > 0) ? spec.substring(0, i).trim() : spec.trim()
    var nbt = (i > 0) ? spec.substring(i) : ''
    var cmd = 'execute in ' + dim + ' run summon ' + id + ' ' +
      Math.floor(x) + ' ' + Math.floor(y) + ' ' + Math.floor(z) + (nbt ? ' ' + nbt : '')
    level.getServer().runCommandSilent(cmd)
  } catch (err) { console.error('[MKSTORY] summon failed: ' + err) }
}

function mkSpawnSilents(p) {
  var dim = String(p.level.dimension)
  var x = Math.floor(p.x), y = Math.floor(p.y), z = Math.floor(p.z)
  for (var i = 0; i < 4; i++) {
    var dx = (i % 2 === 0 ? 1 : -1) * (6 + i * 2)
    var dz = (i < 2 ? 1 : -1) * (5 + i * 2)
    p.server.runCommandSilent('execute in ' + dim + ' run summon minecraft:zombie ' + (x + dx) + ' ' + (y + 1) + ' ' + (z + dz) + ' {Tags:["mk_silent"],PersistenceRequired:1b,CustomName:\'{"text":"缄默的巡礼者","color":"dark_aqua"}\',CustomNameVisible:1b,ArmorItems:[{},{},{},{id:"minecraft:leather_chestplate",Count:1b}],HandItems:[{id:"minecraft:trident",Count:1b},{}]}')
  }
  mkTitle(p, '§8第四夜', '有什么东西从海里走上来。')
  mkSound(p, 'minecraft:ambient.cave', 1, 0.5)
}

function mkSpawnNightmares(p) {
  var dim = String(p.level.dimension)
  var x = Math.floor(p.x), y = Math.floor(p.y), z = Math.floor(p.z)
  for (var i = 0; i < 6; i++) {
    var dx = Math.floor(Math.random() * 16 - 8)
    var dz = Math.floor(Math.random() * 16 - 8)
    p.server.runCommandSilent('execute in ' + dim + ' run summon minecraft:vex ' + (x + dx) + ' ' + (y + 2) + ' ' + (z + dz) + ' {Tags:["mk_nightmare"],PersistenceRequired:1b,CustomName:\'{"text":"梦魇","color":"dark_purple"}\',CustomNameVisible:1b,LifeTicks:12000}')
  }
  mkSay(p, '§5梦魇在哭。它们不需要很强，它们只需要让你听见。')
  mkSound(p, 'minecraft:entity.ghast.scream', 0.6, 1.4)
}

// ---------------- 星之魔女 ----------------
var MK_WITCH = { phase: 0, nameTimer: 0 }


// 在 Boss 战现场旁边真的立一座钟楼（带一口钟），让“钟楼”这个说法成立
function mkPlaceBelfry(p) {
  var dim = String(p.level.dimension)
  var old = mkPosOf(p, 'belfry')
  if (old) return old
  var site = mkSiteInit(p)
  var cx = site.x + 48
  var cz = site.z
  var y0 = site.y - 1
  var srv = p.server
  function cmd(c) { try { srv.runCommandSilent('execute in ' + dim + ' run ' + c) } catch (e) { } }

  var x1 = cx - 4, x2 = cx + 4, z1 = cz - 4, z2 = cz + 4
  var wx1 = x1 + 1, wx2 = x2 - 1, wz1 = z1 + 1, wz2 = z2 - 1

  // 清场（含地基一圈）
  cmd('fill ' + (x1 - 1) + ' ' + y0 + ' ' + (z1 - 1) + ' ' + (x2 + 1) + ' ' + (y0 + 20) + ' ' + (z2 + 1) + ' minecraft:air')
  // 地基：石砖台 + 深板岩砖心
  cmd('fill ' + (x1 - 1) + ' ' + y0 + ' ' + (z1 - 1) + ' ' + (x2 + 1) + ' ' + y0 + ' ' + (z2 + 1) + ' minecraft:stone_bricks')
  cmd('fill ' + x1 + ' ' + y0 + ' ' + z1 + ' ' + x2 + ' ' + y0 + ' ' + z2 + ' minecraft:deepslate_bricks')
  // 一层墙体 5 格高
  cmd('fill ' + x1 + ' ' + (y0 + 1) + ' ' + z1 + ' ' + x2 + ' ' + (y0 + 5) + ' ' + z2 + ' minecraft:stone_bricks hollow')
  cmd('fill ' + wx1 + ' ' + (y0 + 1) + ' ' + wz1 + ' ' + wx2 + ' ' + (y0 + 5) + ' ' + wz2 + ' minecraft:air')
  // 门：西面朝村子，3 格宽 2 格高
  cmd('fill ' + x1 + ' ' + (y0 + 1) + ' ' + (cz - 1) + ' ' + x1 + ' ' + (y0 + 2) + ' ' + (cz + 1) + ' minecraft:air')
  cmd('setblock ' + x1 + ' ' + (y0 + 3) + ' ' + cz + ' minecraft:chiseled_stone_bricks')
  cmd('setblock ' + (x1 - 1) + ' ' + (y0 + 1) + ' ' + (cz - 1) + ' minecraft:cobblestone_wall')
  cmd('setblock ' + (x1 - 1) + ' ' + (y0 + 1) + ' ' + (cz + 1) + ' minecraft:cobblestone_wall')
  cmd('setblock ' + (x1 - 1) + ' ' + (y0 + 4) + ' ' + cz + ' minecraft:lantern[hanging=true]')
  // 一层窗（四面各一）
  cmd('fill ' + (cx - 1) + ' ' + (y0 + 3) + ' ' + z1 + ' ' + (cx + 1) + ' ' + (y0 + 3) + ' ' + z1 + ' minecraft:glass_pane')
  cmd('fill ' + (cx - 1) + ' ' + (y0 + 3) + ' ' + z2 + ' ' + (cx + 1) + ' ' + (y0 + 3) + ' ' + z2 + ' minecraft:glass_pane')
  cmd('fill ' + x2 + ' ' + (y0 + 3) + ' ' + (cz - 1) + ' ' + x2 + ' ' + (y0 + 3) + ' ' + (cz + 1) + ' minecraft:glass_pane')
  // 二层地板（留中间通光）
  cmd('fill ' + x1 + ' ' + (y0 + 6) + ' ' + z1 + ' ' + x2 + ' ' + (y0 + 6) + ' ' + z2 + ' minecraft:stone_bricks')
  cmd('fill ' + (cx - 1) + ' ' + (y0 + 6) + ' ' + (cz - 1) + ' ' + (cx + 1) + ' ' + (y0 + 6) + ' ' + (cz + 1) + ' minecraft:air')
  // 二层墙 4 格高，四面开拱窗（看得见钟）
  cmd('fill ' + x1 + ' ' + (y0 + 7) + ' ' + z1 + ' ' + x2 + ' ' + (y0 + 10) + ' ' + z2 + ' minecraft:stone_bricks hollow')
  cmd('fill ' + wx1 + ' ' + (y0 + 7) + ' ' + wz1 + ' ' + wx2 + ' ' + (y0 + 10) + ' ' + wz2 + ' minecraft:air')
  cmd('fill ' + (cx - 1) + ' ' + (y0 + 8) + ' ' + z1 + ' ' + (cx + 1) + ' ' + (y0 + 9) + ' ' + z1 + ' minecraft:air')
  cmd('fill ' + (cx - 1) + ' ' + (y0 + 8) + ' ' + z2 + ' ' + (cx + 1) + ' ' + (y0 + 9) + ' ' + z2 + ' minecraft:air')
  cmd('fill ' + x1 + ' ' + (y0 + 8) + ' ' + (cz - 1) + ' ' + x1 + ' ' + (y0 + 9) + ' ' + (cz + 1) + ' minecraft:air')
  cmd('fill ' + x2 + ' ' + (y0 + 8) + ' ' + (cz - 1) + ' ' + x2 + ' ' + (y0 + 9) + ' ' + (cz + 1) + ' minecraft:air')
  // 钟
  cmd('setblock ' + cx + ' ' + (y0 + 11) + ' ' + cz + ' minecraft:dark_oak_planks')
  cmd('setblock ' + cx + ' ' + (y0 + 10) + ' ' + cz + ' minecraft:bell[attachment=ceiling,facing=north]')
  // 屋顶：铜块 + 铜台阶
  cmd('fill ' + x1 + ' ' + (y0 + 11) + ' ' + z1 + ' ' + x2 + ' ' + (y0 + 11) + ' ' + z2 + ' minecraft:oxidized_copper')
  cmd('fill ' + (x1 + 1) + ' ' + (y0 + 12) + ' ' + (z1 + 1) + ' ' + (x2 - 1) + ' ' + (y0 + 12) + ' ' + (z2 - 1) + ' minecraft:oxidized_copper')
  cmd('fill ' + (x1 + 2) + ' ' + (y0 + 13) + ' ' + (z1 + 2) + ' ' + (x2 - 2) + ' ' + (y0 + 13) + ' ' + (z2 - 2) + ' minecraft:oxidized_copper')
  cmd('setblock ' + cx + ' ' + (y0 + 14) + ' ' + cz + ' minecraft:lantern')
  // 四角灯 + 门前石板路
  cmd('setblock ' + (x1 - 1) + ' ' + (y0 + 1) + ' ' + (z1 - 1) + ' minecraft:lantern')
  cmd('setblock ' + (x2 + 1) + ' ' + (y0 + 1) + ' ' + (z1 - 1) + ' minecraft:lantern')
  cmd('setblock ' + (x1 - 1) + ' ' + (y0 + 1) + ' ' + (z2 + 1) + ' minecraft:lantern')
  cmd('setblock ' + (x2 + 1) + ' ' + (y0 + 1) + ' ' + (z2 + 1) + ' minecraft:lantern')
  cmd('fill ' + (site.x + 6) + ' ' + y0 + ' ' + (cz - 1) + ' ' + (x1 - 2) + ' ' + y0 + ' ' + (cz + 1) + ' minecraft:gravel')
  cmd('fill ' + (site.x + 6) + ' ' + (y0 + 1) + ' ' + cz + ' ' + (x1 - 2) + ' ' + (y0 + 3) + ' ' + cz + ' minecraft:air')

  mkSetPos(p, 'belfry', cx, y0 + 1, cz)
  mkSay(p, '§7钟楼立起来了：村子外侧 ' + mkRangeTo(p, cx, y0, cz) + ' 格 · ' + mkDir(p, cx, cz) + '，门口挂着灯，钟在里面。')
  return { x: cx, y: y0 + 1, z: cz }
}

function mkSpawnWitch(p) {
  if (mkHasWitch(p)) return
  var level = p.level
  var bell = null
  try { bell = mkPlaceBelfry(p) } catch (eb) { }
  var bx = bell ? bell.x : (Math.floor(p.x) + 10)
  var by = bell ? (bell.y + 1) : (Math.floor(p.y) + 1)
  var bz = bell ? bell.z : Math.floor(p.z)
  try {
    var e = level.createEntity('touhou_little_maid:maid')
    e.setPos(bx, by, bz)
    e.setCustomName(MKComp.literal('§5星之魔女'))
    e.setCustomNameVisible(true)
    e.tags.add('mk_witch')
    try { e.setModelId('geckolib:winefox_magical') } catch (er) { }
    e.setPersistenceRequired()
    level.addFreshEntity(e)
    try {
      var n = mkMembers(p).length
      var hp = 900.0 * (n >= 3 ? 2.5 : (n === 2 ? 1.8 : 1.0))
      e.getAttribute(MKAttr.MAX_HEALTH).setBaseValue(hp)
      e.setHealth(hp)
      e.getAttribute(MKAttr.ATTACK_DAMAGE).setBaseValue(18.0)
      e.getAttribute(MKAttr.MOVEMENT_SPEED).setBaseValue(0.32)
      e.getAttribute(MKAttr.ARMOR).setBaseValue(12.0)
    } catch (er) { }
    p.server.runCommandSilent('bossbar remove mkstory:witch')
    p.server.runCommandSilent('bossbar add mkstory:witch "§5星之魔女 · 陶枝"')
    var bossHp = Math.round(900 * (mkMembers(p).length >= 3 ? 2.5 : (mkMembers(p).length === 2 ? 1.8 : 1.0)))
    p.server.runCommandSilent('bossbar set mkstory:witch max ' + bossHp)
    p.server.runCommandSilent('bossbar set mkstory:witch value ' + bossHp)
    var names = []
    var mm = mkMembers(p)
    for (var mi = 0; mi < mm.length; mi++) names.push(mm[mi].username)
    p.server.runCommandSilent('bossbar set mkstory:witch players ' + names.join(' '))
    p.server.runCommandSilent('bossbar set mkstory:witch visible true')
    MK_WITCH.phase = 1
    MK_WITCH.nameTimer = 0
    mkTitle(p, '§5第四夜', '她是来收账的。')
    mkSound(p, 'minecraft:entity.wither.spawn', 0.7, 1.3)
    mkSay(p, '§5[ 已核销：4 份 · 账平 ]')
  } catch (err) {
    p.tell('§c召唤失败：' + err)
    console.error('[MKSTORY] witch spawn failed: ' + err)
  }
}


// ---------------- 星之魔女 AI（TLM 女仆没有战斗脑，脚本驱动） ----------------
function mkWitchAI(witch) {
  try {
    if (!witch) return
    try { if (witch.health <= 0) return } catch (eh) { return }
    var players = witch.level.getServer().players
    var best = null, bd = 64
    for (var i = 0; i < players.length; i++) {
      try {
        var d0 = witch.distanceToEntity(players[i])
        if (d0 < bd) { bd = d0; best = players[i] }
      } catch (e) { }
    }
    if (!best) return
    try { witch.getLookControl().setLookAt(best, 40, 40) } catch (e1) { }
    if (bd > 2.6) {
      try { witch.getNavigation().moveTo(best.x, best.y, best.z, 1.2) } catch (e2a) { try { witch.getNavigation().moveTo(best, 1.2) } catch (e2) { } }
      // 卡住检测：30 tick 没挪窝就“闪现”到玩家身边（魔女会瞬移很合理）
      try {
        var lx = (MK_WITCH.lx === undefined) ? witch.x : MK_WITCH.lx
        var lz = (MK_WITCH.lz === undefined) ? witch.z : MK_WITCH.lz
        if (Math.abs(witch.x - lx) < 0.35 && Math.abs(witch.z - lz) < 0.35) {
          MK_WITCH.stuck = (MK_WITCH.stuck || 0) + 1
        } else {
          MK_WITCH.stuck = 0
          MK_WITCH.lx = witch.x
          MK_WITCH.lz = witch.z
        }
        if (MK_WITCH.stuck > 30) {
          MK_WITCH.stuck = 0
          var ang = Math.random() * Math.PI * 2
          witch.teleportTo(best.x + Math.cos(ang) * 2, best.y, best.z + Math.sin(ang) * 2)
          witch.level.getServer().runCommandSilent('particle minecraft:large_smoke ' + Math.floor(witch.x) + ' ' + Math.floor(witch.y + 1) + ' ' + Math.floor(witch.z) + ' 0.4 0.6 0.4 0.02 20 normal')
          witch.level.getServer().runCommandSilent('playsound minecraft:entity.enderman.teleport player @a[distance=..40] ' + Math.floor(witch.x) + ' ' + Math.floor(witch.y) + ' ' + Math.floor(witch.z) + ' 1 0.8')
        }
      } catch (est) { }
      try {
        var mv = witch.getDeltaMovement()
        if (witch.horizontalCollision && witch.onGround) witch.setDeltaMovement(mv.x, 0.42, mv.z)
      } catch (e3) { }
    } else {
      try { witch.getNavigation().stop() } catch (e4) { }
      MK_WITCH.melee = (MK_WITCH.melee || 0) + 1
      if (MK_WITCH.melee % 20 === 0) {
        var dmg = (MK_WITCH.phase >= 3) ? 12 : 8
        try { best.hurt(witch.level.damageSources().mobAttack(witch), dmg) } catch (e5) { }
        try { witch.swing('main_hand') } catch (e6) { }
        try { witch.level.getServer().runCommandSilent('execute at @e[tag=mk_witch,limit=1] run playsound minecraft:entity.player.attack.sweep player @a[distance=..40] ~ ~ ~ 0.9 0.8') } catch (e7) { }
      }
    }
    MK_WITCH.ranged = (MK_WITCH.ranged || 0) + 1
    if (bd > 3.5 && bd < 28 && MK_WITCH.ranged % 60 === 0) {
      var dmg2 = (MK_WITCH.phase >= 3) ? 10 : 6
      try { best.hurt(witch.level.damageSources().mobAttack(witch), dmg2) } catch (e8) { }
      try {
        var srv = witch.level.getServer()
        srv.runCommandSilent('particle minecraft:soul_fire_flame ' + Math.floor(best.x) + ' ' + Math.floor(best.y + 1) + ' ' + Math.floor(best.z) + ' 0.3 0.4 0.3 0.02 24 normal')
        srv.runCommandSilent('execute at @e[tag=mk_witch,limit=1] run playsound minecraft:entity.blaze.shoot player @a[distance=..40] ~ ~ ~ 1 0.9')
      } catch (e9) { }
    }
  } catch (err) { }
}

function mkWitchTick(server) {
  // 没有在打 Boss 时不扫描，避免每 tick 遍历实体区域
  MK_WITCH.scan = (MK_WITCH.scan || 0) + 1
  if (!MK_WITCH.phase || MK_WITCH.phase === 0) {
    // 热重载后 phase 会归零；每 10 tick 找一次场上的魔女，找到就直接接管
    if (MK_WITCH.scan % 10 !== 0) return
  }
  var witch = null
  // 直接遍历玩家附近的实体（简单可靠）
  var players = server.players
  for (var i = 0; i < players.length; i++) {
    var p = players[i]
    var near = p.level.getEntitiesWithin(p.boundingBox.inflate(96))
    for (var k = 0; k < near.length; k++) {
      if (near[k].tags && near[k].tags.contains('mk_witch')) { witch = near[k]; break }
    }
    if (witch) break
  }
  if (!witch) { MK_WITCH.phase = 0; return }
  if (MK_WITCH.phase === 0) {
    MK_WITCH.phase = 1
    MK_WITCH.nameTimer = 0
    console.info('[MKSTORY] 重新接管场上的星之魔女 AI')
  }

  mkWitchAI(witch)

  MK_WITCH.nameTimer++
  var maxHp = 900.0
  try { maxHp = witch.getAttribute(MKAttr.MAX_HEALTH).getValue() } catch (e0) { }
  var ratio = (maxHp > 0) ? (witch.health / maxHp) : 0

  // 二阶段：半血召唤 + 开始念名字
  if (ratio <= 0.5 && MK_WITCH.phase < 2) {
    MK_WITCH.phase = 2
    for (var j = 0; j < 4; j++) {
      mkSpawnAt(witch.level, String(witch.level.dimension), 'minecraft:zombie {Tags:["mk_silent"]}', witch.x + j - 2, witch.y, witch.z + 3)
    }
    witch.level.getServer().runCommandSilent('title @a times 8 50 24')
    witch.level.getServer().runCommandSilent('title @a subtitle {"text":"——她开始念名字了。","color":"gray"}')
    witch.level.getServer().runCommandSilent('title @a title {"text":"§5对账","color":"light_purple"}')
  }
  // 三阶段：30% 加速
  if (ratio <= 0.3 && MK_WITCH.phase < 3) {
    MK_WITCH.phase = 3
    try { witch.getAttribute(MKAttr.MOVEMENT_SPEED).setBaseValue(0.42) } catch (e) { }
    try { witch.getAttribute(MKAttr.ATTACK_DAMAGE).setBaseValue(24.0) } catch (e) { }
    witch.level.getServer().runCommandSilent('title @a subtitle {"text":"「我叫陶枝。我爹没敢划我。」","color":"gray"}')
    witch.level.getServer().runCommandSilent('title @a title {"text":"§5清算","color":"red"}')
    mkSayTo(witch.level.getServer(), '§5星之魔女：§f「你身上有四个人的味道。你签了几份？」')
  }
  // 念名字：每 100 tick 让一个村民消失一下
  if (MK_WITCH.phase >= 2 && MK_WITCH.nameTimer % 100 === 0) {
    var p0 = witch.level.getNearestPlayer(witch, 48)
    if (p0) {
      var vil = p0.level.getEntitiesWithin(p0.boundingBox.inflate(40))
      for (var vi = 0; vi < vil.length; vi++) {
        try {
          if (vil[vi].type !== 'minecraft:villager') continue
          var target = vil[vi]
          target.setInvisible(true)
          var sv = p0.server
          mkLater(sv, 80, function () { try { target.setInvisible(false) } catch (e2) { } })
          mkSay(p0, '§8（' + '一个名字' + '被念到了。有人不见了。）')
          break
        } catch (e3) { }
      }
    }
  }
}

function mkSayTo(server, text) {
  var players = server.players
  for (var i = 0; i < players.length; i++) players[i].tell(text)
}

// ---------------- 章节推进 ----------------
function mkStartChapter(p) {
  var c = mkChapter(p)
  if (!c) { p.tell('§c所有章节都已完成。用 §f/mkendinga~d§c 收尾，或 §f/mkreset§c 重来。'); return }
  mkSetStep(p, 0)
  mkTitle(p, c.name, '刻痕 ' + (mkLoops(p) + 1) + ' 道')
  mkSay(p, c.brief)
  mkChapterFx(p, c.id)
  var s = c.steps[0]
  if (s && s.type === 'talk') mkShowNode(p, s.node)
  mkHud(p)
}

function mkChapterFx(p, chId) {
  var s = p.server
  if (chId === 'ch1') {
    s.runCommandSilent('time set 12000')
    s.runCommandSilent('weather clear 6000')
  } else if (chId === 'ch2') {
    s.runCommandSilent('weather rain 4000')
    s.runCommandSilent('time set 14000')
    s.runCommandSilent('effect give ' + p.username + ' minecraft:darkness 6 0 true')
  } else if (chId === 'ch3') {
    s.runCommandSilent('time set 6000')
    s.runCommandSilent('weather clear 6000')
    s.runCommandSilent('particle minecraft:cherry_leaves ' + Math.floor(p.x) + ' ' + Math.floor(p.y + 2) + ' ' + Math.floor(p.z) + ' 3 2 3 0.01 80 normal')
  } else if (chId === 'ch4') {
    s.runCommandSilent('time set 18000')
    s.runCommandSilent('stopsound ' + p.username + ' music')
    s.runCommandSilent('effect give ' + p.username + ' minecraft:darkness 8 0 true')
  }
}

function mkFinishChapter(p) {
  var c = mkChapter(p)
  if (!c) return
  var last = mkLoops(p)
  // 奖励
  if (c.id === 'ch1') {
    mkGiveAll(p, Item.of('minecraft:compass'))
    mkXpAll(p, 300)
    mkSay(p, '§a获得：潮汐罗盘、300 点经验')
  } else if (c.id === 'ch2') {
    mkXpAll(p, 500)
    mkSay(p, '§a获得：500 点经验')
    if (mkFlag(p, 'mercy')) mkSay(p, '§7账本上，你留了白。')
  } else if (c.id === 'ch3') {
    mkGiveAll(p, Item.of('minecraft:nether_star'))
    mkSay(p, '§d获得：誓约之证（下界之星）')
    mkSay(p, '§7描述：持有者承诺「下一次潮来时，第一个交出自己的名字」。')
  }
  mkSetStage(p, mkStage(p) + 1)
  mkParticle(p, 'minecraft:end_rod', 60, 2)
  mkSound(p, 'minecraft:ui.toast.challenge_complete', 1, 1)
  var next = mkChapter(p)
  if (next) {
    mkTitle(p, '§6' + next.name, '下一幕已经开始了。')
    mkChapterFx(p, next.id)
    mkLater(p.server, 80, function () { mkStartChapter(p) })
  } else {
    mkSay(p, '§6四幕结束。钟在等你。')
    mkSay(p, '§7走到四块碑前，右键一块。')
  }
  mkHud(p)
}

// ---------------- 结局 ----------------
function mkEnding(p, key) {
  var k = (key || '').toLowerCase()
  var sac = mkNum(p, 'sacrificed')
  var mercy = mkFlag(p, 'mercy')
  var resonate = mkFlag(p, 'resonate')
  var flower = mkFlag(p, 'flower')

  if (k === 'd') {
    if (!(resonate && mercy && sac === 0)) {
      p.tell('§c隐藏结局条件不满足：需要「共鸣」路线 + 一个名字都没划 + 持有桂花。')
      p.tell('§7当前：共鸣=' + resonate + ' 慈悲=' + mercy + ' 划名=' + sac + ' 桂花=' + flower)
      return
    }
  }
  mkSay(p, '§8§m                                        ')
  if (k === 'a') {
    mkSay(p, '§7你把名字写在簿子最后一页。')
    mkSay(p, '§7世界继续，潮水退去，村子亮着。')
    mkSay(p, '§8——')
    mkSay(p, '§7第六次潮来的时候，新的守灯人在灯塔下醒来，')
    mkSay(p, '§7看到石板上新刻的一行：「灯必须亮着。」')
    mkSay(p, '§7下面有人用小刀补了一句：「别信这句话。——第五个」')
    mkSay(p, '§7他把那行字凿掉了。他不知道自己为什么要凿。')
    mkNextLoop(p)
    mkSetStage(p, 0)
    mkSetStep(p, 0)
    mkSay(p, '§8（刻痕 ' + (mkLoops(p) + 1) + ' 道。世界会记得这一次。）')
  } else if (k === 'b') {
    mkSay(p, '§7你熄掉四盏灯。名字全部归还。')
    mkSay(p, '§7一夜之间，所有人想起了所有事。')
    mkSay(p, '§7世界在三天内冷下去，但没有人再忘记谁。')
    mkSay(p, '§8——')
    mkSay(p, '§e萤：§f「这次我记得你的名字了。」')
    mkSay(p, '§e萤：§f「你叫什么来着？」')
    mkSay(p, '§7她笑着哭：「……我忘了。但我记得我记得过。」')
    mkSetStage(p, 99)
  } else if (k === 'c') {
    mkSay(p, '§7你把自己的名字交给协议，换来「女仆不算记忆」。')
    mkSay(p, '§7世界活着，她们留下，但没有任何人能说出你是谁。')
    mkSay(p, '§8——')
    mkSay(p, '§7她们叫你「你」。这已经足够了。')
    mkSetStage(p, 99)
  } else if (k === 'd') {
    mkSay(p, '§7你在簿子上写「零」，然后烧掉簿子和灯塔。')
    mkSay(p, '§7协议停止运转。世界开始以「记得」为燃料慢慢变亮。')
    mkSay(p, '§8——')
    mkSay(p, '§7潮水退去时，海底露出一座城市的屋顶。')
    mkSay(p, '§7屋顶上有人写字，字迹很旧：')
    mkSay(p, '§f§l「灯可以不亮。」')
    mkSetStage(p, 99)
  } else {
    p.tell('§c用法：/mkstory ending a|b|c|d')
    p.tell('§7a=签（延续） b=停灯（毁灭） c=换名（牺牲） d=隐藏（需共鸣+未划名+桂花）')
    return
  }
  mkSound(p, 'minecraft:ui.toast.challenge_complete', 1, 0.8)
  mkParticle(p, 'minecraft:end_rod', 120, 3)
  mkSay(p, '§8§m                                        ')
}

// ---------------- 目标判定 ----------------
// ---------------- 指路（找不到人 / 找不到灯的时候用） ----------------
function mkDir(p, x, z) {
  var dx = x - p.x
  var dz = z - p.z
  if (Math.abs(dx) < 1 && Math.abs(dz) < 1) return '脚下'
  var ns = dz < -1 ? '北' : (dz > 1 ? '南' : '')
  var ew = dx < -1 ? '西' : (dx > 1 ? '东' : '')
  if (ns && ew) {
    if (Math.abs(dz) > Math.abs(dx) * 2.2) ew = ''
    else if (Math.abs(dx) > Math.abs(dz) * 2.2) ns = ''
  }
  return ns + ew
}

function mkRangeTo(p, x, y, z) {
  var dx = x - p.x, dy = y - p.y, dz = z - p.z
  return Math.round(Math.sqrt(dx * dx + dy * dy + dz * dz))
}

function mkNearestUnlitLamp(p) {
  var best = null
  for (var i = 0; i < 4; i++) {
    var pos = null
    try { pos = mkGetPos(p, 'lamp' + i) } catch (e) { }
    if (!pos) continue
    var lit = false
    try { lit = String(p.level.getBlock(pos.x, pos.y, pos.z).id) === 'minecraft:sea_lantern' } catch (e2) { }
    if (lit) continue
    var r = mkRangeTo(p, pos.x, pos.y, pos.z)
    if (!best || r < best.r) best = { x: pos.x, y: pos.y, z: pos.z, r: r }
  }
  return best
}

function mkNearestEndingPos(p) {
  var keys = ['a', 'b', 'c', 'd']
  var best = null
  for (var i = 0; i < keys.length; i++) {
    var pos = null
    try { pos = mkGetPos(p, 'end' + keys[i]) } catch (e) { }
    if (!pos) continue
    var r = mkRangeTo(p, pos.x, pos.y, pos.z)
    if (!best || r < best.r) best = { x: pos.x, y: pos.y, z: pos.z, r: r }
  }
  return best
}

function mkTargetHint(p, s) {
  if (!s) return ''
  try {
    if (s.type === 'talk') {
      var npc = mkNearestNpc(p, 128)
      if (!npc) {
        var vs = mkPosOf(p, 'village')
        if (vs) return '§7' + '（老陶他们还在村子里 · ' + mkRangeTo(p, vs.x, vs.y, vs.z) + ' 格 · ' + mkDir(p, vs.x, vs.z) + '，右键潮汐罗盘问路）'
        return '§7' + '（跟着潮汐罗盘走）'
      }
      var nm = 'NPC'
      try { nm = String(npc.getName().getString()) } catch (e) { }
      return '§7' + '（' + nm + ' 在 ' + mkRangeTo(p, npc.x, npc.y, npc.z) + ' 格 · ' + mkDir(p, npc.x, npc.z) + '）'
    }
    if (s.type === 'light') {
      var lamp = mkNearestUnlitLamp(p)
      if (!lamp) return '§7' + '（灯都亮了）'
      return '§7' + '（没亮的灯还差 ' + (s.n - mkNum(p, 'lamps')) + ' 盏 · 最近一盏 ' + lamp.r + ' 格 · ' + mkDir(p, lamp.x, lamp.z) + '）'
    }
    if (s.type === 'ledger') return '§7' + '（主手拿名字簿：右键=合上；潜行+右键=划名）'
    if (s.type === 'ending') {
      var end = mkNearestEndingPos(p)
      if (!end) return '§7'
      return '§7' + '（最近的碑 ' + end.r + ' 格 · ' + mkDir(p, end.x, end.z) + '，走过去按 ; ）'
    }
    if (s.type === 'boss') {
      var bf = mkPosOf(p, 'belfry')
      if (bf) return '§7' + '（钟楼 · ' + mkRangeTo(p, bf.x, bf.y, bf.z) + ' 格 · ' + mkDir(p, bf.x, bf.z) + '，走过去她就会出来）'
      return '§7' + '（她的血条在上方）'
    }
  } catch (err) { }
  return ''
}

function mkPointAt(p) {
  var s = mkCurStep(p)
  if (!s) return
  if (s.type !== 'talk' && s.type !== 'ledger') return
  var dim = String(p.level.dimension)
  try { p.server.runCommandSilent('execute in ' + dim + ' run effect give @e[tag=mk_story_npc,limit=12] minecraft:glowing 4 0 true') } catch (e) { }
  try { p.server.runCommandSilent('execute in ' + dim + ' run particle minecraft:end_rod @e[tag=mk_story_npc,limit=12] ~ ~2.3 ~ 0.15 0.15 0.15 0.01 3 normal') } catch (e2) { }
  if (s.type === 'talk' && !mkNearestNpc(p, 96)) {
    try { mkEnsureNpcs(p) } catch (e3) { }
  }
}

function mkHud(p) {
  var c = mkChapter(p)
  if (!c) return
  var s = c.steps[mkStep(p)]
  if (!s) return
  var prog = ''
  if (s.type === 'kill') prog = ' §7' + Math.min(mkNum(p, 'kills_' + s.tag), s.n) + '/' + s.n
  else if (s.type === 'light') prog = ' §7' + Math.min(mkNum(p, 'lamps'), s.n) + '/' + s.n
  var hint = ''
  try { hint = mkTargetHint(p, s) } catch (eHint) { }
  p.server.runCommandSilent('title ' + p.username + ' actionbar {"text":' + JSON.stringify('§e▸ ' + s.text + prog + hint) + ',"color":"yellow"}')
}

function mkCheckObjective(p) {
  var s = mkCurStep(p)
  if (!s) return
  if (s.type === 'kill') {
    var k = mkNum(p, 'kills_' + s.tag)
    if (k >= s.n) {
      p.tell('§a目标完成：' + s.text)
      var c = mkChapter(p)
      var ni = mkStep(p) + 1
      if (c && c.steps[ni]) {
        mkSetStep(p, ni)
        var nx = c.steps[ni]
        if (nx.type === 'talk') mkShowNode(p, nx.node)
        mkHud(p)
      } else {
        mkFinishChapter(p)
      }
    }
  }
}

// ---------------- 命令 ----------------
ServerEvents.commandRegistry(function (event) {
  var L = event.commands.literal

  function simple(name, fn) {
    event.register(L(name).executes(function (ctx) {
      try { fn(ctx.source.playerOrException, ctx) } catch (err) {
        ctx.source.playerOrException.tell('§c出错了：' + err)
        console.error('[MKSTORY] ' + name + ': ' + err)
      }
      return 1
    }))
  }

  simple('mkstory', function (p) { mkStatus(p) })
  simple('mkstatus', function (p) { mkStatus(p) })
  
simple('mkwitchai', function (p) {
  var players = p.server.players
  var witch = null
  var near = p.level.getEntitiesWithin(p.boundingBox.inflate(128))
  for (var i = 0; i < near.length; i++) {
    try { if (near[i].tags && near[i].tags.contains('mk_witch')) { witch = near[i]; break } } catch (e) { }
  }
  if (!witch) { p.tell('§c附近 128 格内没有找到星之魔女（mk_witch）'); return }
  var d = -1
  try { d = p.distanceToEntity(witch) } catch (e2) { }
  var navOk = 'n/a'
  try { navOk = String(!!witch.getNavigation()) } catch (e3) { navOk = 'ERR ' + e3 }
  p.tell('§b[魔女诊断]§7 找到实体；距离 ' + Math.round(d) + ' 格；phase=' + MK_WITCH.phase +
    '；血量 ' + Math.round(witch.health) + '；导航=' + navOk)
  MK_WITCH.phase = 1
  mkWitchAI(witch)
  p.tell('§7已强制跑一次 AI；若她仍不动，把上面这行发给我。')
})

simple('mkbelfry', function (p) {
  try { mkD(p).putString('mkPos_belfry', '') } catch (e) { }
  var b = mkPlaceBelfry(p)
  p.tell('§7钟楼已重建：X ' + b.x + ' Y ' + b.y + ' Z ' + b.z + '（走正门，钟在楼上）')
})

simple('mknpc', function (p) { mkSpawnNpcs(p) })
  simple('mkstart', function (p) { mkStartChapter(p) })
  simple('mkreset', function (p) {
    var d = mkD(p)
    d.putInt('mkStage', 0); d.putInt('mkStep', 0)
    d.putInt('mkN_lamps', 0); d.putInt('mkN_sacrificed', 0)
    p.tell('§7账本被撕掉了。刻痕还在：' + mkLoops(p) + ' 道。')
  })
  simple('mkboss', function (p) {
    if (!mkFlag(p, 'bond') && mkStage(p) < 3) { p.tell('§c你还没有立下誓约。先走完第三幕。'); return }
    mkSpawnWitch(p)
  })
  simple('mkact', function (p) { mkInteract(p) })
  simple('mktalk', function (p) {
    var st = mkCurStep(p)
    if (st && st.type === 'talk') mkShowNode(p, st.node)
    else mkSay(p, '§7现在没有人想说话。')
  })
  simple('mkwhere', function (p) {
    var c = mkChapter(p)
    if (!c) { p.tell('§7四幕都结束了。去四块碑前按 ; 选结局。'); return }
    var s = c.steps[mkStep(p)]
    if (!s) { p.tell('§7这一幕正在收尾，等一会儿。'); return }
    p.tell('§6' + c.name + ' §8· 你现在要做的是：')
    p.tell('§f§e' + s.text)
    var hint = mkTargetHint(p, s)
    if (hint) p.tell(hint)
    if (s.type === 'talk') {
      var n = mkNearestNpc(p, 128)
      if (n) p.tell('§7坐标：X ' + Math.floor(n.x) + ' Y ' + Math.floor(n.y) + ' Z ' + Math.floor(n.z))
    } else if (s.type === 'light') {
      var lamp = mkNearestUnlitLamp(p)
      if (lamp) p.tell('§7最近没亮的灯：X ' + lamp.x + ' Y ' + lamp.y + ' Z ' + lamp.z)
    } else if (s.type === 'ending') {
      var en = mkNearestEndingPos(p)
      if (en) p.tell('§7最近的碑：X ' + en.x + ' Y ' + en.y + ' Z ' + en.z + '§7（走过去按 ; ）')
    }
  })
  // 划名字：划掉离你最近的村民（不用命令参数，避免解析风险）
  simple('mkledger', function (p) {
    var st = mkCurStep(p)
    if (!st || st.type !== 'ledger') { p.tell('§c现在还没有名字簿可以划。'); return }
    var list = p.level.getEntitiesWithin(p.boundingBox.inflate(32))
    var target = null
    for (var i = 0; i < list.length; i++) {
      try { if (list[i].type === 'minecraft:villager') { target = list[i]; break } } catch (e) { }
    }
    if (!target) { p.tell('§c附近没有村民。去村子里再试，或者用 §f/mkmercy§c 选择不划。'); return }
    var nm = '一个村民'
    try { nm = String(target.getCustomName() ? target.getCustomName().getString() : '一个村民') } catch (e2) { }
    try { target.setCustomName(MKComp.literal('（ ）')); target.setCustomNameVisible(true) } catch (e3) { }
    mkLedger(p, nm)
  })
  simple('mkmercy', function (p) { mkLedger(p, 'none') })

  for (var i = 1; i <= 9; i++) {
    (function (n) {
      simple('mkpick' + n, function (p) { mkPick(p, n, true) })
    })(i)
  }
  for (var j = 1; j <= MK_CHAPTERS.length; j++) {
    (function (n) {
      simple('mknext' + n, function (p) {
        mkSetStage(p, n - 1)
        mkStartChapter(p)
      })
    })(j)
  }
  var ends = ['a', 'b', 'c', 'd']
  for (var k = 0; k < ends.length; k++) {
    (function (key) {
      simple('mkending' + key, function (p) { mkEnding(p, key) })
    })(ends[k])
  }
})


function mkStatus(p) {
  var loops = mkLoops(p)
  var c = mkChapter(p)
  p.tell('§8§m                                        ')
  p.tell('§6《潮汐协议》§7 · 灯塔上的刻痕：§f' + (loops + 1) + ' 道')
  if (mkStage(p) === 99) {
    p.tell('§7故事已经结束。§f/mkendinga§7 可以开始下一次轮回。')
    return
  }
  if (!c) { p.tell('§7没有正在进行的章节。§f/mkstart'); return }
  var s = c.steps[mkStep(p)]
  p.tell('§e' + c.name)
  p.tell('§7当前目标：§f' + (s ? s.text : '（无）'))
  if (s && s.type === 'light') p.tell('§7灯：§f' + mkNum(p, 'lamps') + '/' + s.n)
  if (s && s.type === 'kill') p.tell('§7进度：§f' + mkNum(p, 'kills_' + s.tag) + '/' + s.n)
  p.tell('§8划掉的名字：' + mkNum(p, 'sacrificed') + ' 份' + (mkFlag(p, 'mercy') ? ' §7（你选择了不划）' : ''))
  p.tell('§8分支：恨=' + (mkFlag(p, 'hate') ? '是' : '否') + '  共鸣=' + (mkFlag(p, 'resonate') ? '是' : '否') + '  誓约=' + (mkFlag(p, 'bond') ? '是' : '否'))
  p.tell('§8§m                                        ')
}

// ---------------- 剧情地点（村庄 / 营地 / 钟楼） ----------------
var MKTagKey = Java.loadClass('net.minecraft.tags.TagKey')
var MKRegistries = Java.loadClass('net.minecraft.core.registries.Registries')
var MKRL = Java.loadClass('net.minecraft.resources.ResourceLocation')
var MKBlockPos = Java.loadClass('net.minecraft.core.BlockPos')

function mkPosOf(p, key) {
  try {
    var s = String(mkD(p).getString('mkPos_' + key))
    if (s && s.length > 2 && s !== 'null') {
      var a = s.split(',')
      return { x: parseInt(a[0], 10), y: parseInt(a[1], 10), z: parseInt(a[2], 10) }
    }
  } catch (e) { }
  return null
}

function mkLocate(p, structureId) {
  try {
    var key = MKTagKey.create(MKRegistries.STRUCTURE, new MKRL(structureId))
    var ox = Math.floor(p.x), oy = Math.floor(p.y), oz = Math.floor(p.z)
    var origin = new MKBlockPos(ox, oy, oz)
    var found = p.level.findNearestMapStructure(key, origin, 60, false)
    if (!found) return null
    var bp = found.getFirst()
    var dx = bp.getX() - ox, dz = bp.getZ() - oz
    return { x: bp.getX(), y: bp.getY() + 1, z: bp.getZ(), d: Math.round(Math.sqrt(dx * dx + dz * dz)) }
  } catch (e) { return null }
}

function mkFindVillage(p) {
  // 1) 192 格内已经有村民 → 就是它
  try {
    var best = null, bd = 1e9
    var list = p.level.getEntitiesWithin(p.boundingBox.inflate(192))
    for (var i = 0; i < list.length; i++) {
      try {
        if (list[i].type !== 'minecraft:villager') continue
        var dd = p.distanceToEntity(list[i])
        if (dd < bd) { bd = dd; best = list[i] }
      } catch (e) { }
    }
    if (best) return { x: Math.floor(best.x), y: Math.floor(best.y) + 1, z: Math.floor(best.z), d: Math.round(bd), real: true }
  } catch (e2) { }
  // 2) 结构定位
  var ids = ['minecraft:village_plains', 'minecraft:village_taiga', 'minecraft:village_snowy', 'minecraft:village_desert', 'minecraft:village_savanna']
  var near = null
  for (var k = 0; k < ids.length; k++) {
    var v = mkLocate(p, ids[k])
    if (v && (!near || v.d < near.d)) near = v
  }
  if (near) { near.real = true; return near }
  return null
}

// 附近没有村子 → 64 格外扎个小营地（石台 + 木柱 + 屋顶 + 灯笼）
function mkBuildCamp(p) {
  var dim = String(p.level.dimension)
  var cx = Math.floor(p.x) + 64
  var cz = Math.floor(p.z)
  var cy = Math.floor(p.y)
  try {
    p.server.runCommandSilent('execute in ' + dim + ' run fill ' + (cx - 5) + ' ' + (cy - 1) + ' ' + (cz - 5) + ' ' + (cx + 5) + ' ' + cy + ' ' + (cz + 5) + ' minecraft:cobblestone')
    p.server.runCommandSilent('execute in ' + dim + ' run fill ' + (cx - 5) + ' ' + (cy + 1) + ' ' + (cz - 5) + ' ' + (cx + 5) + ' ' + (cy + 4) + ' ' + (cz + 5) + ' minecraft:oak_planks hollow')
    p.server.runCommandSilent('execute in ' + dim + ' run fill ' + (cx - 4) + ' ' + (cy + 1) + ' ' + (cz - 4) + ' ' + (cx + 4) + ' ' + (cy + 4) + ' ' + (cz + 4) + ' minecraft:air')
    p.server.runCommandSilent('execute in ' + dim + ' run fill ' + (cx - 5) + ' ' + (cy + 4) + ' ' + (cz - 5) + ' ' + (cx + 5) + ' ' + (cy + 4) + ' ' + (cz + 5) + ' minecraft:dark_oak_planks')
    p.server.runCommandSilent('execute in ' + dim + ' run setblock ' + (cx - 6) + ' ' + (cy + 2) + ' ' + (cz - 6) + ' minecraft:lantern[hanging=true]')
    p.server.runCommandSilent('execute in ' + dim + ' run setblock ' + (cx + 6) + ' ' + (cy + 2) + ' ' + (cz + 6) + ' minecraft:lantern[hanging=true]')
    p.server.runCommandSilent('execute in ' + dim + ' run setblock ' + cx + ' ' + (cy + 1) + ' ' + cz + ' minecraft:campfire')
    // 门：东墙开 2 格高的门洞
    p.server.runCommandSilent('execute in ' + dim + ' run fill ' + (cx + 5) + ' ' + (cy + 1) + ' ' + (cz - 1) + ' ' + (cx + 5) + ' ' + (cy + 2) + ' ' + (cz + 1) + ' minecraft:air')
    p.server.runCommandSilent('execute in ' + dim + ' run setblock ' + (cx + 5) + ' ' + (cy + 3) + ' ' + cz + ' minecraft:oak_slab')
  } catch (e) { console.error('[MKSTORY] camp: ' + e) }
  return { x: cx, y: cy + 1, z: cz, d: 64, real: false }
}

// 地点只算一次，之后从 persistentData 读
function mkSiteInit(p) {
  var v = mkPosOf(p, 'village')
  if (v) return v
  var found = mkFindVillage(p)
  if (!found) found = mkBuildCamp(p)
  mkSetPos(p, 'village', found.x, found.y, found.z)
  try { if (!mkHasItem(p, 'minecraft:compass')) mkGiveAll(p, Item.of('minecraft:compass')) } catch (eg) { }
  if (found.real) mkSay(p, '§7（老陶他们就在村子里的空地上——' + found.d + ' 格 · ' + mkDir(p, found.x, found.z) + '。§f右键潮汐罗盘§7 随时问路。）')
  else mkSay(p, '§7（附近没有村子，老陶在 ' + found.d + ' 格外的营地扎了营。§f右键潮汐罗盘§7 问路。）')
  return found
}

function mkCompassUse(p) {
  var st = mkCurStep(p)
  var t = null, nm = ''
  if (!st) { t = mkPosOf(p, 'belfry'); nm = '钟楼' }
  else if (st.type === 'talk' || st.type === 'ledger') { t = mkPosOf(p, 'village'); nm = '村子（老陶他们）' }
  else if (st.type === 'light') {
    var l = mkNearestUnlitLamp(p)
    if (l) { t = { x: l.x, y: l.y, z: l.z }; nm = '还没亮的灯' } else { t = mkPosOf(p, 'village'); nm = '村子' }
  } else if (st.type === 'boss') { t = mkPosOf(p, 'belfry'); nm = '钟楼' }
  else if (st.type === 'ending') {
    var en = mkNearestEndingPos(p)
    if (en) { t = { x: en.x, y: en.y, z: en.z }; nm = '碑' }
  }
  if (!t) { p.tell('§7潮汐罗盘一动不动。'); return }
  var r = mkRangeTo(p, t.x, t.y, t.z)
  p.tell('§b潮汐罗盘§7：§f' + nm + '§7 在 §f' + r + ' 格§7 · §f' + mkDir(p, t.x, t.z) + '§7（X ' + t.x + ' Y ' + t.y + ' Z ' + t.z + '）')
  try { p.server.runCommandSilent('playsound minecraft:block.note_block.chime player ' + p.username + ' ~ ~ ~ 1 1.6') } catch (e) { }
  try { p.server.runCommandSilent('particle minecraft:end_rod ' + Math.floor(p.x) + ' ' + (Math.floor(p.y) + 1.2) + ' ' + Math.floor(p.z) + ' 0.25 0.25 0.25 0.01 10 normal') } catch (e2) { }
}

if (typeof ItemEvents !== 'undefined') ItemEvents.rightClicked('minecraft:compass', function (event) {
  try {
    var p = null
    try { p = event.player } catch (e1) { }
    if (!p) { try { p = event.getPlayer() } catch (e2) { } }
    if (p) mkCompassUse(p)
  } catch (err) { console.error('[MKSTORY] compass: ' + err) }
})

function mkNpcClear(p) {
  var dim = String(p.level.dimension)
  try { p.server.runCommandSilent('execute in ' + dim + ' run kill @e[type=!minecraft:player,tag=mk_story_npc]') } catch (e) { console.error('[MKSTORY] clear npc: ' + e) }
}

function mkSpawnNpcs(p) {
  // 先把旧的（包括历史上重复出来的）全清掉，保证永远只有一套
  mkNpcClear(p)
  var dim = String(p.level.dimension)
  var site = mkSiteInit(p)
  var x = site.x, y = site.y, z = site.z
  var slots = [
    { key: 'mila', name: '§d米拉', model: 'geckolib:winefox_saint', dx: 2, dz: 0, kind: 'maid' },
    { key: 'jenny', name: '§b珍妮', model: 'geckolib:sta', dx: -2, dz: 0, kind: 'maid' },
    { key: 'rin', name: '§a凛', model: 'geckolib:zhiban_new_year', dx: 0, dz: 2, kind: 'maid' },
    { key: 'taotao', name: '§6老陶', model: null, dx: 3, dz: 2, kind: 'villager' }
  ]
  var made = 0
  for (var i = 0; i < slots.length; i++) {
    var sl = slots[i]
    var tx = x + sl.dx, ty = y + 1, tz = z + sl.dz
    try {
      if (sl.kind === 'maid') {
        var m = p.level.createEntity('touhou_little_maid:maid')
        m.setPos(tx, ty, tz)
        try { m.setCustomName(MKComp.literal(sl.name)); m.setCustomNameVisible(true) } catch (en) { }
        m.tags.add('mk_story_npc')
        m.tags.add('mk_npc_' + sl.key)
        try { m.setModelId(sl.model) } catch (er) { }
        m.setPersistenceRequired()
        p.level.addFreshEntity(m)
      } else {
        p.server.runCommandSilent('execute in ' + dim + ' run summon minecraft:villager ' + tx + ' ' + ty + ' ' + tz +
          ' {Tags:["mk_story_npc","mk_npc_' + sl.key + '"],PersistenceRequired:1b,CustomName:\'{"text":"老陶","color":"gold"}\',CustomNameVisible:1b,Profession:"minecraft:farmer",VillagerData:{profession:"minecraft:farmer",type:"minecraft:plains",level:3}}')
      }
      made++
    } catch (err) { p.tell('§c摆 NPC 失败：' + err) }
  }
  if (made > 0) mkSay(p, '§7村子里的空地上，米拉、珍妮、凛站在那里。老陶在旁边数着什么。')
  return made
}


function mkSetPos(p, key, x, y, z) { mkWriteAll(p, 'mkPos_' + key, 'str', x + ',' + y + ',' + z) }
function mkGetPos(p, key) {
  var v = mkD(p).getString('mkPos_' + key)
  if (!v) return null
  var a = v.split(',')
  if (a.length !== 3) return null
  return { x: parseInt(a[0]), y: parseInt(a[1]), z: parseInt(a[2]) }
}

function mkPlaceLamps(p) {
  if (mkFlag(p, 'lampsPlaced')) return
  mkSetFlag(p, 'lampsPlaced')
  var dim = String(p.level.dimension)
  var x = Math.floor(p.x), y = Math.floor(p.y), z = Math.floor(p.z)
  var ring = [[6, 0], [-6, 0], [0, 6], [0, -6]]
  for (var i = 0; i < 4; i++) {
    var lx = x + ring[i][0]
    var lz = z + ring[i][1]
    var ly = y + 1
    p.server.runCommandSilent('execute in ' + dim + ' run setblock ' + lx + ' ' + ly + ' ' + lz + ' minecraft:lantern keep')
    mkSetPos(p, 'lamp' + i, lx, ly, lz)
    try { p.server.runCommandSilent('particle minecraft:end_rod ' + lx + ' ' + (ly + 0.5) + ' ' + lz + ' 0.2 0.2 0.2 0.01 12 normal') } catch (e) { }
  }
  mkSay(p, '§7四盏没点着的灯就在你周围。走过去，右键它们。')
}

function mkTryLightBlock(p, bx, by, bz) {
  for (var i = 0; i < 4; i++) {
    var pos = mkGetPos(p, 'lamp' + i)
    if (!pos) continue
    if (pos.x === bx && pos.y === by && pos.z === bz) {
      var dim = String(p.level.dimension)
      p.server.runCommandSilent('execute in ' + dim + ' run setblock ' + bx + ' ' + by + ' ' + bz + ' minecraft:sea_lantern keep')
      mkD(p).putString('mkPos_lamp' + i, '')
      mkLightUp(p)
      return true
    }
  }
  return false
}

var MK_ENDING_BLOCKS = [
  { key: 'a', block: 'minecraft:stone_bricks', label: '碑一 · 签下' },
  { key: 'b', block: 'minecraft:lantern', label: '碑二 · 停灯' },
  { key: 'c', block: 'minecraft:copper_block', label: '碑三 · 换名' },
  { key: 'd', block: 'minecraft:sea_lantern', label: '碑四 · 烧掉簿子' }
]

function mkPlaceEndings(p) {
  if (mkFlag(p, 'endingsPlaced')) return
  mkSetFlag(p, 'endingsPlaced')
  var dim = String(p.level.dimension)
  var x = Math.floor(p.x), y = Math.floor(p.y), z = Math.floor(p.z)
  var off = [[3, 0], [-3, 0], [0, 3], [0, -3]]
  for (var i = 0; i < 4; i++) {
    var bx = x + off[i][0]
    var bz = z + off[i][1]
    p.server.runCommandSilent('execute in ' + dim + ' run setblock ' + bx + ' ' + (y + 1) + ' ' + bz + ' ' + MK_ENDING_BLOCKS[i].block + ' keep')
    mkSetPos(p, 'end' + MK_ENDING_BLOCKS[i].key, bx, y + 1, bz)
  }
  mkSay(p, '§7四块碑立在你周围：')
  for (var k = 0; k < 4; k++) mkSay(p, '§7  ' + MK_ENDING_BLOCKS[k].label)
  mkSay(p, '§7按 分号 ; 选你站得最近的那一块，就是你的答案。')
}

function mkTryEndingBlock(p, bx, by, bz) {
  for (var i = 0; i < MK_ENDING_BLOCKS.length; i++) {
    var key = MK_ENDING_BLOCKS[i].key
    var pos = mkGetPos(p, 'end' + key)
    if (!pos) continue
    if (pos.x === bx && pos.y === by && pos.z === bz) {
      mkEnding(p, key)
      return true
    }
  }
  return false
}

// 拿着名字簿时：潜行+右键=划名，右键=不划
function mkTryLedger(p) {
  var step = mkCurStep(p)
  if (!step || step.type !== 'ledger') return false
  var holding = null
  try { holding = p.mainHandItem } catch (e) { }
  var isBook = false
  try { isBook = !!holding && String(holding.id) === 'minecraft:written_book' } catch (e2) { }
  if (!isBook) {
    p.tell('§7先拿着那本名字簿（在物品栏里），再右键。')
    return true
  }
  var sneak = false
  try { sneak = p.isShiftKeyDown() } catch (e3) { }
  if (!sneak) { mkLedger(p, 'none'); return true }
  // 潜行：划掉离你最近的村民
  var list = p.level.getEntitiesWithin(p.boundingBox.inflate(32))
  var name = '一个村民'
  for (var i = 0; i < list.length; i++) {
    try {
      if (list[i].type !== 'minecraft:villager') continue
      var cn = list[i].getCustomName()
      name = cn ? String(cn.getString()) : '一个村民'
      list[i].setCustomName(MKComp.literal('（ ）'))
      list[i].setCustomNameVisible(true)
      break
    } catch (e4) { }
  }
  mkLedger(p, name)
  return true
}

function mkHasItem(p, id, n) {
  try {
    var inv = p.inventory
    var slots = inv.getSlots()
    var c = 0
    for (var i = 0; i < slots; i++) {
      var st = inv.getStackInSlot(i)
      if (st && String(st.id) === id) c += st.count
    }
    return c >= (n || 1)
  } catch (e) { return false }
}

function mkTrySpawnWitch(p) {
  var step = mkCurStep(p)
  if (!step || step.type !== 'boss') return
  if (mkHasWitch(p)) return
  if (!mkHasItem(p, 'minecraft:nether_star', 1)) {
    p.tell('§7誓约之证不在身上。它应该在第三幕结束时给了你。')
    return
  }
  mkSpawnWitch(p)
}

function mkHasWitch(p) {
  var list = p.level.getEntitiesWithin(p.boundingBox.inflate(96))
  for (var i = 0; i < list.length; i++) {
    try { if (list[i].tags && list[i].tags.contains('mk_witch')) return true } catch (e) { }
  }
  return false
}

// 走近 NPC 自动开口
function mkAllNpcs(level) {
  var out = []
  try {
    var all = level.getAllEntities()
    for (var i = 0; i < all.length; i++) {
      try { if (all[i].tags && all[i].tags.contains('mk_story_npc')) out.push(all[i]) } catch (e) { }
    }
  } catch (err) { }
  return out
}

// 保证场上「每个名字只有一个」：缺的补、太远的挪过来、多出来的删掉
function mkEnsureNpcs(p) {
  if (mkNearestNpc(p, 160)) return 0
  var now = 0
  try { now = p.server.tickCount } catch (et) { }
  var last = 0
  try { last = mkD(p).getLong('mkNpcFixAt') } catch (el) { }
  if (last > 0 && now - last < 600) return 0
  try { mkWriteAll(p, 'mkNpcFixAt', 'long', now) } catch (ew) { }
  p.tell('§7（他们还在村子里，没跟过来——§f右键潮汐罗盘§7 问方向。）')
  return 0
}

function mkNearestNpc(p, r) {
  var list = p.level.getEntitiesWithin(p.boundingBox.inflate(r || 8))
  var best = null
  var bd = 1e9
  for (var i = 0; i < list.length; i++) {
    try {
      if (!list[i].tags || !list[i].tags.contains('mk_story_npc')) continue
      var d = p.distanceToEntity(list[i])
      if (d < bd) { bd = d; best = list[i] }
    } catch (e) { }
  }
  return best
}

function mkAutoTalk(p, force) {
  var s = mkCurStep(p)
  if (!s || s.type !== 'talk') return
  var key = String(mkStage(p)) + '_' + String(mkStep(p))
  var said = mkD(p).getString('mkTalkKey') === key
  if (said && !force) return
  var npc = force ? null : mkNearestNpc(p, 7)
  if (!force && !npc) return
  if (!force) mkWriteAll(p, 'mkTalkKey', 'str', key)
  if (npc) mkSay(p, '§8（' + (npc.getName ? String(npc.getName().getString()) : '有人') + '抬起头看你。）')
  mkShowNode(p, s.node)
}

// 进场自动开场（只在第一幕第一句且没开过时触发）
function mkAutoStart(p) {
  if (mkD(p).getBoolean('mkF_autostart')) return
  if (mkStage(p) !== 0 || mkStep(p) !== 0) return
  mkSetFlag(p, 'autostart')
  mkSay(p, '§8你在灯塔下醒来。潮水刚退。')
  mkLater(p.server, 60, function () {
    if (!mkFlag(p, 'npcPlaced')) { mkSetFlag(p, 'npcPlaced'); mkSpawnNpcs(p) }
    mkStartChapter(p)
  })
}

// ---------------- 事件 ----------------
BlockEvents.rightClicked(function (event) {
  try {
    var p = null
    try { p = event.player } catch (e1) { }
    if (!p) { try { p = event.getPlayer() } catch (e2) { } }
    if (!p) return
    var s = mkCurStep(p)
    var bx = 0, by = 0, bz = 0
    try {
      var b = event.block
      bx = Math.floor(b.x); by = Math.floor(b.y); bz = Math.floor(b.z)
    } catch (e3) { return }
    if (s && s.type === 'ending') { if (mkTryEndingBlock(p, bx, by, bz)) { event.cancel(); return } }
    if (s && s.type === 'light') {
      if (mkTryLightBlock(p, bx, by, bz)) { event.cancel(); return }
      return
    }
    if (s && s.type === 'ledger') { mkTryLedger(p); event.cancel(); return }
  } catch (err) { console.error('[MKSTORY] rightClick: ' + err) }
})

EntityEvents.death(function (event) {
  try {
    var e = null
    try { e = event.entity } catch (e1) { }
    if (!e) { try { e = event.getEntity() } catch (e2) { } }
    if (!e || !e.tags) return
    var tag = ''
    if (e.tags.contains('mk_silent')) tag = 'mk_silent'
    else if (e.tags.contains('mk_nightmare')) tag = 'mk_nightmare'
    else if (e.tags.contains('mk_witch')) tag = 'mk_witch'
    if (!tag) return

    var src = null
    try { src = event.source } catch (e1) { }
    if (!src) { try { src = event.getSource() } catch (e2) { } }
    var attacker = null
    if (src) {
      try { attacker = src.player } catch (e3) { }
      if (!attacker) { try { attacker = src.getPlayer() } catch (e4) { } }
    }
    if (attacker) {
      mkAddNum(attacker, 'kills_' + tag, 1)
      if (tag === 'mk_silent' && mkNum(attacker, 'kills_mk_silent') === 1) {
        attacker.tell('§7它掉了一件东西：湿透的围裙（上面绣着半个「满」字）。')
        attacker.server.runCommandSilent('give ' + attacker.username + ' minecraft:leather_chestplate{display:{Name:\'{"text":"湿透的围裙"}\'}} 1')
      }
      mkCheckObjective(attacker)
    }
    if (tag === 'mk_witch') {
      var p = attacker
      if (p) {
        p.server.runCommandSilent('bossbar remove mkstory:witch')
        p.server.runCommandSilent('title ' + p.username + ' times 10 60 30')
        p.server.runCommandSilent('title ' + p.username + ' subtitle {"text":"她死了。她没有还手。","color":"gray"}')
        p.server.runCommandSilent('title ' + p.username + ' title {"text":"§5账平","color":"light_purple"}')
        p.give(Item.of('minecraft:glow_berries'))
        p.tell('§7她掉了一枝烧焦的桂花（用发光浆果代替）。')
        mkSetFlag(p, 'flower')
        mkSetFlag(p, 'bossDown')
        mkSetStep(p, 2)
        p.tell('§7钟响了。')
        mkPlaceEndings(p)
      }
    }
  } catch (err) { console.error('[MKSTORY] death: ' + err) }
})

ServerEvents.tick(function (event) {
  var server = null
  try { server = event.server } catch (e1) { }
  if (!server) { try { server = event.getServer() } catch (e2) { } }
  if (!server) return
  mkQueueTick(server)
  var t = server.tickCount
  if (t % 20 !== 0) return
  mkWTickSafe(server)
  if (t % 40 !== 0) return
  var players = server.players
  for (var i = 0; i < players.length; i++) {
    var p = players[i]
    try { mkHud(p) } catch (e) { }
    try { mkAutoTalk(p) } catch (e2) { }
    try { mkPointAt(p) } catch (e4) { }
    try {
      var st = mkCurStep(p)
      if (st && (st.type === 'boss' || st.type === 'ending')) {
        if (st.type === 'boss' && !mkHasWitch(p) && t % 100 === 0) mkTrySpawnWitch(p)
      }
    } catch (e3) { }
  }
})

function mkWTickSafe(server) {
  try { mkWitchTick(server) } catch (err) { }
}

PlayerEvents.loggedIn(function (event) {
  try {
    var p = null
    try { p = event.player } catch (e1) { }
    if (!p) { try { p = event.getPlayer() } catch (e2) { } }
    if (!p) return
    // 每次进世界先把队伍放回村子，保证永远只有一套（并且不在玩家脚边）
    try { mkSiteInit(p) } catch (es0) { }
    try { mkSpawnNpcs(p) } catch (en) { console.error('[MKSTORY] login npc: ' + en) }
    if (!mkCoopJoin(p)) mkAutoStart(p)
  } catch (err) { console.error('[MKSTORY] login: ' + err) }
})
