// 干跑校验 dust2.js v4（不需要游戏）
const fs = require('fs')
const src = fs.readFileSync(
  'C:/Users/belfry/workspaceRE/mc-anime/game/.minecraft/kubejs/server_scripts/dust2.js',
  'utf8'
)
const code = src.slice(0, src.indexOf('ServerEvents.commandRegistry'))
const sandbox = {}
const fn = new Function(
  'sandbox',
  code +
    '\n;sandbox.d2Terrain = d2Terrain; sandbox.d2Plan = d2Plan; sandbox.consts = {D2_CELL:D2_CELL,D2_WALL_H:D2_WALL_H,D2_CRAWL:D2_CRAWL,D2_VERSION:D2_VERSION}; return sandbox'
)
const api = fn(sandbox)

const fakePlayer = { x: 0, y: 64, z: 0, level: { dimension: 'minecraft:overworld' } }
const plan = api.d2Plan(fakePlayer)
const t = api.d2Terrain()

// 统计
let maxFill = 0
let blocks = 0
for (const c of plan.cmds) {
  const m = c.match(/fill (-?\d+) (-?\d+) (-?\d+) (-?\d+) (-?\d+) (-?\d+)/)
  if (!m) continue
  const n =
    (Math.abs(+m[4] - +m[1]) + 1) * (Math.abs(+m[5] - +m[2]) + 1) * (Math.abs(+m[6] - +m[3]) + 1)
  blocks += n
  if (n > maxFill) maxFill = n
}
console.log('版本 v' + api.consts.D2_VERSION)
console.log('指令数 ' + plan.cmds.length + '，方块 ' + blocks + '，最大单条 ' + maxFill)

// 蹲行区
const crawl = api.consts.D2_CRAWL
let crawlCells = 0
for (const c of crawl) crawlCells += (c[2] - c[0] + 1) * (c[3] - c[1] + 1)
console.log('蹲行区格数 ' + crawlCells)

// 可达性（相邻高度差 <= 1 视为可走）
const walk = t.walk
const hmap = t.hmap
const startKey = Object.keys(walk)[0]
const seen = new Set([startKey])
const queue = [startKey]
const nbr = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1]
]
while (queue.length) {
  const k = queue.shift()
  const [x, z] = k.split(',').map(Number)
  for (const [dx, dz] of nbr) {
    const nk = x + dx + ',' + (z + dz)
    if (!walk[nk] || seen.has(nk)) continue
    if (Math.abs((hmap[nk] || 0) - (hmap[k] || 0)) > 1) continue
    seen.add(nk)
    queue.push(nk)
  }
}
const all = Object.keys(walk).length
console.log('可走格 ' + all + '，从起点可达 ' + seen.size + (seen.size === all ? ' ✅ 全通' : ' ❌ 有断点'))

// 关键线路检查
function connected(a, b) {
  const ka = a[0] + ',' + a[1]
  const kb = b[0] + ',' + b[1]
  return seen.has(ka) && seen.has(kb)
}
const checks = [
  ['T 出生点', [41, 6]],
  ['CT 出生点', [42, 56]],
  ['A 点', [58, 46]],
  ['A 坑', [59, 35]],
  ['B 点', [14, 52]],
  ['B 平台', [12, 54]],
  ['A1 抬高段', [51, 34]],
  ['A1 长 A 口', [55, 34]],
  ['A1 中路口', [47, 34]],
  ['B1 抬高段', [24, 31]],
  ['B1 蹲行二段', [31, 31]],
  ['B1 中路口', [37, 31]],
  ['B1 B 洞口', [19, 31]]
]
let bad = 0
for (const [name, k] of checks) {
  const key = k[0] + ',' + k[1]
  const ok = seen.has(key)
  if (!ok) bad++
  console.log('  ' + (ok ? '✅' : '❌') + ' ' + name + ' (' + key + ') 高 ' + (hmap[key] || 0))
}
console.log(bad === 0 ? '全部关键点可达 ✅' : bad + ' 个点不可达 ❌')

// 验证 A1 是否连通「长 A ↔ 中路」、B1 是否连通「B 洞 ↔ 中路」而不靠其它路
function onlyPaths(blockSet) {
  const seenB = new Set([startKey])
  const q = [startKey]
  while (q.length) {
    const k = q.shift()
    const [x, z] = k.split(',').map(Number)
    for (const [dx, dz] of nbr) {
      const nk = x + dx + ',' + (z + dz)
      if (!walk[nk] || seenB.has(nk) || blockSet.has(nk)) continue
      if (Math.abs((hmap[nk] || 0) - (hmap[k] || 0)) > 1) continue
      seenB.add(nk)
      q.push(nk)
    }
  }
  return seenB
}
// 断掉 A1 中段，看长 A 是否还能到中路（应不能 → 说明 A1 是必经）
const a1mid = new Set()
for (let x = 50; x <= 52; x++) for (let z = 33; z <= 36; z++) a1mid.add(x + ',' + z)
const noA1 = onlyPaths(a1mid)
console.log('断开 A1 中段后 长 A(58,30) 仍可达？' + (noA1.has('58,30') ? '是（A1 不是唯一通路）' : '否（A1 是长 A ↔ 中路的关键通路）'))

// ---- a1b1 局部模式校验 ----
const originX = Math.floor(fakePlayer.x) + 4
const originZ = Math.floor(fakePlayer.z) + 4
const cells = [[46, 32, 58, 37], [18, 29, 39, 34]]
const boxes = cells.map((bc) => [
  originX + bc[0] * 2 - 1,
  originX + (bc[2] + 1) * 2,
  originZ + bc[1] * 2 - 1,
  originZ + (bc[3] + 1) * 2
])
const keep = []
for (const c of plan.cmds) {
  const m = /(?:fill|setblock) (-?\d+) (-?\d+) (-?\d+)(?: (-?\d+) (-?\d+) (-?\d+))?/.exec(c)
  if (!m) continue
  const x0 = +m[1], x1 = m[4] === undefined ? x0 : +m[4]
  const z0 = +m[3], z1 = m[6] === undefined ? z0 : +m[6]
  const loX = Math.min(x0, x1), hiX = Math.max(x0, x1)
  const loZ = Math.min(z0, z1), hiZ = Math.max(z0, z1)
  if (boxes.some((b) => loX <= b[1] && hiX >= b[0] && loZ <= b[3] && hiZ >= b[2])) keep.push(c)
}
console.log('a1b1 局部指令数 ' + keep.length + '（全图 ' + plan.cmds.length + '）')
let minX = 1e9, maxX = -1e9, minZ = 1e9, maxZ = -1e9
for (const c of keep) {
  const m = /fill (-?\d+) (-?\d+) (-?\d+) (-?\d+) (-?\d+) (-?\d+)/.exec(c)
  if (!m) continue
  minX = Math.min(minX, +m[1], +m[4]); maxX = Math.max(maxX, +m[1], +m[4])
  minZ = Math.min(minZ, +m[3], +m[6]); maxZ = Math.max(maxZ, +m[3], +m[6])
}
console.log('局部范围 X ' + minX + '~' + maxX + '，Z ' + minZ + '~' + maxZ + '（应只落在两条通道内）')
