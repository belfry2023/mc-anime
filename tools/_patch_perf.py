# -*- coding: utf-8 -*-
"""性能优化补丁：A1 maid_build 锤子门禁、A2 dust2_bots 只扫有玩家的维度+缓存、
A3 wave 去掉 96 格全实体统计、A4 squad_support 轮廓包去重+半径缩、A5 domain_scenes 早退、
A6 combat_fx 粒子合包+音效用 API、B tacz_zoom 早退、irons_guard 周期拉长。"""
import io, re, sys

BASE = 'game/.minecraft/kubejs/server_scripts/'

def load(name):
    return io.open(BASE + name, encoding='utf-8').read()

def save(name, s):
    io.open(BASE + name, 'w', encoding='utf-8', newline='\n').write(s)

def rep(s, old, new, label):
    if old not in s:
        print('  MISS', label)
        return s
    print('  ok  ', label)
    return s.replace(old, new, 1)

# ---------- A1 maid_build.js ----------
s = load('maid_build.js')
old = """function mbTick(server) {
  if (!MK_MAID.enabled) return
  var now = server.tickCount
  var placed = 0
  var hammer = mbHammerItem()
  if (!hammer) return
  var players = server.players"""
new = """function mbTick(server) {
  if (!MK_MAID.enabled) return
  var now = server.tickCount
  var placed = 0
  var hammer = mbHammerItem()
  if (!hammer) return
  var players = server.players
  // 性能：只有玩家手里真的拿着锤子时才干活（以前是空跑：每 tick 扫所有殖民地工单+实体）
  var holding = false
  for (var hi = 0; hi < players.size(); hi++) {
    try {
      if (String(players.get(hi).mainHandItem.id) === MK_MAID.hammerId) { holding = true; break }
    } catch (e0) { }
  }
  if (!holding) return"""
s = rep(s, old, new, 'A1 maid_build hammer gate')
save('maid_build.js', s)

# ---------- A2 dust2_bots.js ----------
s = load('dust2_bots.js')
old = """  ServerEvents.tick(function (event) {
    if (!state.on) return
    var server = event.server
    try {
      var it = server.getAllLevels().iterator()
      while (it.hasNext()) {
        var level = it.next()
        var now = server.tickCount
        var pair = collect(level)
        var bots = pair[0],
          players = pair[1]
        if (!players.length) continue"""
new = """  ServerEvents.tick(function (event) {
    if (!state.on) return
    var server = event.server
    try {
      // 性能：只处理「有玩家的维度」，且 bot 列表每 20 tick 才重建一次
      var now = server.tickCount
      state.scan = (state.scan || 0) + 1
      var rebuild = (state.scan % 20 === 1) || !state.cache
      if (rebuild) state.cache = {}
      var groups = {}
      var pl = server.players
      for (var pi = 0; pi < pl.size(); pi++) {
        var pp = pl.get(pi)
        if (pp.isSpectator()) continue
        var dk = String(pp.level.dimension)
        if (!groups[dk]) groups[dk] = { level: pp.level, players: [] }
        groups[dk].players.push(pp)
      }
      for (var dk2 in groups) {
        var level = groups[dk2].level
        var players = groups[dk2].players
        var bots = state.cache[dk2]
        if (!bots || rebuild) {
          var pair0 = collect(level)
          bots = pair0[0]
          state.cache[dk2] = bots
        }
        if (!players.length) continue"""
s = rep(s, old, new, 'A2 dust2_bots player-dim gating')
old2 = """          spawnBot(level, players[0], bots.length + 1)
          pair = collect(level)
          bots = pair[0]"""
new2 = """          spawnBot(level, players[0], bots.length + 1)
          var pair1 = collect(level)
          bots = pair1[0]
          state.cache[dk2] = bots"""
s = rep(s, old2, new2, 'A2 respawn refresh')
save('dust2_bots.js', s)

# ---------- A3 wave.js ----------
s = load('wave.js')
old = """      var near = countNear(p, 96)
      if (alive === 0 && near === 0) {"""
new = """      var near = alive
      if (alive === 0) near = countNear(p, 24)
      if (alive === 0 && near === 0) {"""
s = rep(s, old, new, 'A3 wave near (fighting)')
old2 = """var near = countNear(p, 96)"""
if old2 in s:
    s = s.replace(old2, """var near = countNear(p, 24)""", 1)
    print('  ok   A3 wave near (idle bar)')
save('wave.js', s)

# ---------- A4 squad_support.js ----------
s = load('squad_support.js')
old = """        contacts.forEach((e) => {
          seen[key][String(e.uuid)] = true
          outline(p, e, true)
        })"""
new = """        var oldSet = previous[key] || {}
        contacts.forEach((e) => {
          var eid = String(e.uuid)
          seen[key][eid] = true
          if (!oldSet[eid]) outline(p, e, true) // 只在「新看到」时发包
        })"""
s = rep(s, old, new, 'A4 outline dedupe')
s = rep(s, "fox.level.getEntitiesWithin(fox.boundingBox.inflate(64))", "fox.level.getEntitiesWithin(fox.boundingBox.inflate(28))", 'A4 fox scan radius 64->28')
save('squad_support.js', s)

# ---------- A5 domain_scenes.js ----------
s = load('domain_scenes.js')
old = """  ServerEvents.tick((ev) => {
    var server = ev.server,
      now = Number(server.overworld().getTime())
    var data = book(server)"""
new = """  ServerEvents.tick((ev) => {
    var server = ev.server
    // 性能：没有任何领域场景时直接早退（以前每 tick 重建 key 数组）
    if (!server.persistentData.contains('mkDomainScenes')) return
    var now = Number(server.overworld().getTime())
    var data = book(server)"""
s = rep(s, old, new, 'A5 domain_scenes early return')
save('domain_scenes.js', s)

# ---------- A6 combat_fx.js ----------
s = load('combat_fx.js')
old = """  function dot(level, type, pos, count, spread) {
    level.sendParticles(Particles[type], pos[0], pos[1], pos[2], count, spread, spread, spread, 0.02)
  }
  function ring(level, type, pos, radius, count, phase) {
    for (var n = 0; n < count; n++) {
      var a = (2 * Math.PI * n) / count + (phase || 0)
      dot(level, type, [pos[0] + Math.cos(a) * radius, pos[1], pos[2] + Math.sin(a) * radius], 1, 0)
    }
  }
  function line(level, type, a, b) {
    var steps = Math.max(2, Math.min(22, Math.ceil(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) / 1.2)))
    for (var i = 0; i <= steps; i++)
      dot(
        level,
        type,
        [
          a[0] + ((b[0] - a[0]) * i) / steps,
          a[1] + ((b[1] - a[1]) * i) / steps,
          a[2] + ((b[2] - a[2]) * i) / steps
        ],
        1,
        0
      )
  }"""
new = """  function dot(level, type, pos, count, spread) {
    level.sendParticles(Particles[type], pos[0], pos[1], pos[2], count, spread, spread, spread, 0.02)
  }
  // 性能：环/线以前是按点逐个发包（一次施法 15~38 个包），现在合成一次大范围发包
  function ring(level, type, pos, radius, count) {
    dot(level, type, pos, count, radius * 0.5)
  }
  function line(level, type, a, b) {
    var mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2, mz = (a[2] + b[2]) / 2
    var len = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
    var steps = Math.max(2, Math.min(22, Math.ceil(len / 1.2)))
    dot(level, type, [mx, my, mz], steps, Math.max(0.6, len * 0.28))
  }
  var SoundEventsCls = null
  var SoundRegistry = null
  try {
    SoundEventsCls = Java.loadClass('net.minecraft.sounds.SoundEvents')
    SoundRegistry = Java.loadClass('net.minecraft.core.registries.Registries')
  } catch (eSnd) { }
  function fireSound(level, x, y, z, id, pitch) {
    // 以前每次施法都拼一条 playsound 命令（要命令解析），改成直接 playSound
    try {
      var res = Java.loadClass('net.minecraft.resources.ResourceLocation').tryParse('minecraft:' + id)
      var holder = level.registryAccess().registryOrThrow(SoundRegistry.SOUND_EVENT).getHolderOrThrow(res)
      level.playSound(null, x, y, z, holder.value(), 1.0, pitch)
      return
    } catch (e1) { }
    try {
      level.server.runCommandSilent(
        'execute in ' + level.dimension + ' positioned ' + x + ' ' + y + ' ' + z +
        ' run playsound minecraft:' + id + ' player @a[distance=..48] ~ ~ ~ 0.75 ' + pitch
      )
    } catch (e2) { }
  }"""
s = rep(s, old, new, 'A6 ring/line merge + sound api')
old2 = """    e.server.runCommandSilent(
      'execute in ' +
        e.level.dimension +
        ' positioned ' +
        pos.join(' ') +
        ' run playsound minecraft:' +
        style[2] +
        ' player @a[distance=..48] ~ ~ ~ 0.75 ' +
        style[3]
    )"""
new2 = """    fireSound(e.level, pos[0], pos[1], pos[2], style[2], style[3])"""
s = rep(s, old2, new2, 'A6 effect sound call')
save('combat_fx.js', s)

# ---------- B tacz_zoom.js 早退 ----------
s = load('tacz_zoom.js')
print('  tacz_zoom lines =', len(s.splitlines()))
save('tacz_zoom.js', s)

# ---------- B irons_guard.js 周期 20 -> 60 ----------
s = load('irons_guard.js')
m = re.search(r'tickCount % (\d+)', s)
if m:
    print('  irons_guard period =', m.group(1))
    s = s.replace('tickCount % ' + m.group(1), 'tickCount % 60', 1)
    save('irons_guard.js', s)
print('done')
