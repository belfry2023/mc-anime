// dust2.js —— 生成一张 2 倍比例的 CS:GO Dust2（de_dust2）经典布局竞技场
// 用法：站到一片空地上（建议创造 + 平坦地形），输入 /mkdust2
// 内容：A 点高台 / A 坑 / B 平台 / 猫道(A 小道) / 短 A / VIP 看台 / 上层隧道台阶 / 中路狗洞 / 各类箱子
// 说明：地形是从零铺出来的（会清空范围内原有方块）；所有 /fill 在命令执行时一次跑完
var D2_VERSION = 4

var D2_CELL = 2      // 1 格 = 2 方块
var D2_WALL_H = 7    // 墙高（方块）
var D2_FOUND = 3     // 地基厚度

// 房间/通道：[x1, z1, x2, z2]，单位=格，z 越大越靠 CT 出生点
var D2_RECTS = [
  [33, 3, 50, 10],   // T 出生点
  [40, 11, 44, 20],  // T 中路（suicide）
  [22, 4, 33, 9],    // T 隧道口
  [14, 9, 23, 20],   // 上层隧道（B 洞）
  [8, 21, 18, 44],   // B 隧道
  [51, 4, 60, 12],   // T 坡道
  [55, 13, 61, 17],  // 长门（Long Doors）
  [56, 18, 64, 40],  // 长 A
  [52, 41, 70, 55],  // A 点
  [33, 43, 46, 47],  // 猫道（Catwalk）
  [44, 44, 53, 50],  // 短 A
  [38, 21, 46, 44],  // 中路
  [39, 45, 45, 49],  // 中路 CT 门
  [32, 50, 52, 62],  // CT 出生点
  [24, 52, 33, 58],  // CT → B 通道
  [8, 45, 26, 60],   // B 点
  [47, 33, 55, 36],  // A1 转点通道（长 A ↔ 中路，抬高的隧道）
  [19, 30, 37, 33]   // B1 转点通道（B 洞 ↔ 中路，先上后下）
]

// 高台/凹坑：[x1, z1, x2, z2, 高度(方块，可为负)]
var D2_PLATFORMS = [
  [33, 43, 42, 44, 2],   // 猫道（A 小道）抬高的走道
  [44, 44, 53, 50, 2],   // 短 A 抬高
  [54, 43, 64, 50, 3],   // A 平台
  [65, 42, 69, 46, 2],   // VIP 看台（A 点北侧）
  [9, 51, 15, 57, 4],    // B 平台（back plat）
  [14, 11, 23, 13, 2],   // 上层隧道抬高段
  [57, 33, 62, 37, -2],  // A 坑（长 A 里的下凹地）
  [50, 33, 52, 36, 3],   // A1 通道中段抬高
  [23, 30, 25, 33, 2]    // B1 通道中段抬高
]

// 斜坡/台阶：[x1, z1, x2, z2, 轴('x'|'z'), 起点高, 终点高]
var D2_RAMPS = [
  [57, 38, 63, 42, 'z', 0, 3],   // 长 A → A 平台
  [56, 50, 63, 53, 'z', 3, 0],   // A 平台 → A 点南侧
  [50, 45, 53, 49, 'x', 2, 3],   // 短 A → A 平台
  [43, 43, 46, 44, 'x', 2, 0],   // 小道 → 中路
  [65, 47, 69, 49, 'z', 2, 0],   // VIP 看台 → A 点
  [15, 51, 19, 57, 'x', 4, 0],   // B 平台 → B 点
  [14, 9, 23, 11, 'z', 0, 2],    // 上层隧道入口台阶
  [14, 13, 23, 17, 'z', 2, 0],   // 上层隧道 → 下层
  [57, 36, 62, 39, 'z', -2, 0], // A 坑 → 长 A
  [47, 33, 50, 36, 'x', 0, 3],   // A1：中路 → 抬高段（4 格 0→3，每级 1 格）
  [53, 33, 56, 36, 'x', 3, 0],   // A1：抬高段 → 长 A（4 格 3→0，每级 1 格）
  [19, 30, 22, 33, 'x', 0, 2],   // B1：B 洞 → 抬高段
  [26, 30, 29, 33, 'x', 2, 0]    // B1：抬高段 → 下层
]

// 额外墙体（用来隔出狗洞）：[x, z]
var D2_BLOCK_CELLS = [
  [38, 36], [39, 36], [40, 36], [41, 36], [44, 36], [45, 36], [46, 36]
]
// 狗洞（低矮开口，头顶只有 2 格）：[x, z]
var D2_HOLES = [
  [42, 36], [43, 36]
]

// 蹲行区（矩形，净高 1.5 格，站着过不去）：[x1, z1, x2, z2]
var D2_CRAWL = [
  [51, 33, 52, 36], // A1 抬高段上的矮顶
  [24, 30, 25, 33], // B1 抬高段上的矮顶
  [31, 30, 32, 33]  // B1 下层第二段矮顶
]

// 掩体/箱子：[x, z, 高度(方块，相对该处地面)]
var D2_CRATES = [
  [55, 44, 3], [58, 46, 2], [62, 48, 3], [60, 51, 2], [66, 44, 2],   // A 点 / VIP
  [58, 26, 3], [61, 33, 2], [57, 21, 2],                            // 长 A
  [41, 30, 2], [44, 37, 3], [40, 40, 2],                            // 中路
  [12, 48, 3], [16, 52, 2], [21, 56, 3], [24, 58, 2], [10, 56, 2],  // B 点
  [12, 30, 2], [15, 38, 3],                                         // B 洞
  [36, 6, 2], [47, 7, 2],                                           // T 出生点
  [35, 55, 2], [49, 57, 2]                                          // CT 出生点
]

var D2_SPAWNS = [
  [41, 6, 'T 出生点'],
  [42, 56, 'CT 出生点']
]

// 局部补建用的区域框（格坐标 x1,z1,x2,z2）：/mkdust2 a1b1 只铺这些范围
var D2_PART_CELLS = [
  [46, 32, 58, 37], // A1 通道（含两侧墙）
  [18, 29, 39, 34]  // B1 通道（含两侧墙）
]

// ---------- 地形计算 ----------
function d2Terrain() {
  var walk = {}
  var hmap = {}
  var i, r, x, z

  function markWalk(k) { walk[k] = true; if (hmap[k] === undefined) hmap[k] = 0 }

  for (i = 0; i < D2_RECTS.length; i++) {
    r = D2_RECTS[i]
    for (x = r[0]; x <= r[2]; x++) for (z = r[1]; z <= r[3]; z++) markWalk(x + ',' + z)
  }

  // 高台
  for (i = 0; i < D2_PLATFORMS.length; i++) {
    var p = D2_PLATFORMS[i]
    for (x = p[0]; x <= p[2]; x++) {
      for (z = p[1]; z <= p[3]; z++) {
        var kp = x + ',' + z
        if (walk[kp]) hmap[kp] = p[4]
      }
    }
  }

  // 斜坡：沿轴线性插值成台阶
  for (i = 0; i < D2_RAMPS.length; i++) {
    var rp = D2_RAMPS[i]
    var axis = rp[4], h0 = rp[5], h1 = rp[6]
    var n = (axis === 'x') ? (rp[2] - rp[0]) : (rp[3] - rp[1])
    if (n < 1) n = 1
    for (x = rp[0]; x <= rp[2]; x++) {
      for (z = rp[1]; z <= rp[3]; z++) {
        var t = (axis === 'x') ? (x - rp[0]) : (z - rp[1])
        var frac = t / n
        var hh = Math.round(h0 + (h1 - h0) * frac)
        var kr = x + ',' + z
        if (walk[kr]) hmap[kr] = hh
      }
    }
  }

  // 额外墙体：从可走集合里挖掉
  for (i = 0; i < D2_BLOCK_CELLS.length; i++) {
    delete walk[D2_BLOCK_CELLS[i][0] + ',' + D2_BLOCK_CELLS[i][1]]
    delete hmap[D2_BLOCK_CELLS[i][0] + ',' + D2_BLOCK_CELLS[i][1]]
  }

  // 狗洞
  var hole = {}
  for (i = 0; i < D2_HOLES.length; i++) {
    var kh = D2_HOLES[i][0] + ',' + D2_HOLES[i][1]
    walk[kh] = true
    if (hmap[kh] === undefined) hmap[kh] = 0
    hole[kh] = true
  }

  // 蹲行区：整块矩形都算可走 + 标记 lowCeil（与狗洞同样处理：地面铺半砖 → 净高 1.5）
  for (i = 0; i < D2_CRAWL.length; i++) {
    var cr = D2_CRAWL[i]
    for (x = cr[0]; x <= cr[2]; x++) {
      for (z = cr[1]; z <= cr[3]; z++) {
        var kc = x + ',' + z
        walk[kc] = true
        if (hmap[kc] === undefined) hmap[kc] = 0
        hole[kc] = true
      }
    }
  }

  // 边界
  var minX = 1e9, maxX = -1e9, minZ = 1e9, maxZ = -1e9
  for (var k in walk) {
    var pp = k.split(',')
    var cx = parseInt(pp[0], 10), cz = parseInt(pp[1], 10)
    if (cx < minX) minX = cx
    if (cx > maxX) maxX = cx
    if (cz < minZ) minZ = cz
    if (cz > maxZ) maxZ = cz
  }

  // 墙：非可走、且四邻有可走
  var wall = {}
  var dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]]
  for (var k2 in walk) {
    var q = k2.split(',')
    var qx = parseInt(q[0], 10), qz = parseInt(q[1], 10)
    for (var d = 0; d < 4; d++) {
      var nk = (qx + dirs[d][0]) + ',' + (qz + dirs[d][1])
      if (!walk[nk]) wall[nk] = true
    }
  }

  var crate = {}
  for (i = 0; i < D2_CRATES.length; i++) crate[D2_CRATES[i][0] + ',' + D2_CRATES[i][1]] = D2_CRATES[i][2]

  return {
    walk: walk, wall: wall, hmap: hmap, hole: hole, crate: crate,
    minX: minX, maxX: maxX, minZ: minZ, maxZ: maxZ,
    dirs: dirs
  }
}

// 取某格高度（墙格用邻居判断）
function d2NeighborHeights(t, key) {
  var q = key.split(',')
  var qx = parseInt(q[0], 10), qz = parseInt(q[1], 10)
  var hs = []
  for (var d = 0; d < 4; d++) {
    var nk = (qx + t.dirs[d][0]) + ',' + (qz + t.dirs[d][1])
    if (t.walk[nk]) hs.push(t.hmap[nk])
  }
  return hs
}

// 生成每一列（block 列）的竖向剖面 [{by,ty,id}]
function d2Column(t, cellX, cellZ, floorY) {
  var key = cellX + ',' + cellZ
  var segs = []
  var base = floorY - D2_FOUND - 2
  var isWalk = t.walk[key] === true
  var isWall = t.wall[key] === true

  if (isWalk) {
    var H = floorY + t.hmap[key]
    // 地面以下填实
    if (H - 1 >= base) segs.push({ by: base, ty: H - 1, id: 'minecraft:sandstone' })
    segs.push({ by: H, ty: H, id: 'minecraft:smooth_sandstone' })
    var top = H
    var ch = t.crate[key] || 0
    if (ch > 0) {
      segs.push({ by: H + 1, ty: H + ch, id: 'minecraft:oak_planks' })
      top = H + ch
    }
    var hs = d2NeighborHeights(t, key)
    hs.push(t.hmap[key])
    var maxH = Math.max.apply(null, hs)
    var ceiling = floorY + maxH + D2_WALL_H
    if (t.hole[key]) {
      // 狗洞：地面铺一层台阶（半砖）把净高从 2 格压到 1.5 格 → 只能蹲着/爬着过
      if (ch <= 0) {
        segs.push({ by: H + 1, ty: H + 1, id: 'minecraft:smooth_sandstone_slab[type=bottom]' })
        segs.push({ by: H + 2, ty: H + 2, id: 'minecraft:air' })
      } else {
        segs.push({ by: H + 2, ty: H + 2, id: 'minecraft:air' })
      }
      if (H + 3 <= ceiling) segs.push({ by: H + 3, ty: ceiling, id: 'minecraft:cut_sandstone' })
    } else {
      if (top + 1 <= ceiling) segs.push({ by: top + 1, ty: ceiling, id: 'minecraft:air' })
    }
    return segs
  }

  if (isWall) {
    var nh = d2NeighborHeights(t, key)
    if (!nh.length) return []
    var maxN = Math.max.apply(null, nh)
    var topY = floorY + maxN + D2_WALL_H
    segs.push({ by: base, ty: topY, id: 'minecraft:cut_sandstone' })
    return segs
  }

  return []
}

function d2Sig(segs) {
  var s = ''
  for (var i = 0; i < segs.length; i++) s += segs[i].by + ':' + segs[i].ty + ':' + segs[i].id + '|'
  return s
}

function d2Plan(player) {
  var dim = String(player.level.dimension)
  var t = d2Terrain()

  var originX = Math.floor(player.x) + 4
  var originZ = Math.floor(player.z) + 4
  var floorY = Math.floor(player.y)

  var bx0 = originX + t.minX * D2_CELL - 1
  var bx1 = originX + (t.maxX + 1) * D2_CELL
  var bz0 = originZ + t.minZ * D2_CELL - 1
  var bz1 = originZ + (t.maxZ + 1) * D2_CELL

  var cmds = []
  for (var z = bz0; z <= bz1; z++) {
    var cellZ = Math.floor((z - originZ) / D2_CELL)
    // 每列剖面 + 签名
    var cols = []
    for (var x = bx0; x <= bx1; x++) {
      var cellX = Math.floor((x - originX) / D2_CELL)
      var segs = d2Column(t, cellX, cellZ, floorY)
      cols.push({ x: x, segs: segs, sig: d2Sig(segs) })
    }
    // 合并相同剖面
    var i = 0
    while (i < cols.length) {
      if (!cols[i].segs.length) { i++; continue }
      var j = i
      while (j + 1 < cols.length && cols[j + 1].sig === cols[i].sig) j++
      var segsR = cols[i].segs
      for (var s = 0; s < segsR.length; s++) {
        cmds.push('execute in ' + dim + ' run fill ' + cols[i].x + ' ' + segsR[s].by + ' ' + z + ' ' + cols[j].x + ' ' + segsR[s].ty + ' ' + z + ' ' + segsR[s].id)
      }
      i = j + 1
    }
  }

  // 出生点金块
  var marks = []
  for (var k = 0; k < D2_SPAWNS.length; k++) {
    var sp = D2_SPAWNS[k]
    var sx = originX + sp[0] * D2_CELL
    var sz = originZ + sp[1] * D2_CELL
    var hm = t.hmap[sp[0] + ',' + sp[1]] || 0
    for (var dz = 0; dz < D2_CELL; dz++) {
      cmds.push('execute in ' + dim + ' run fill ' + sx + ' ' + (floorY + hm) + ' ' + (sz + dz) + ' ' + (sx + 1) + ' ' + (floorY + hm) + ' ' + (sz + dz) + ' minecraft:gold_block')
    }
    marks.push({ name: sp[2], x: sx, y: floorY + hm + 1, z: sz })
  }

  // 灯光 1：墙面上嵌海晶灯（每 5 格一处，离地 3 格，替换墙块 → 不影响走位与弹道）
  var lampCount = 0
  for (var lz = bz0; lz <= bz1; lz += 2) {
    var lcz = Math.floor((lz - originZ) / D2_CELL)
    for (var lx = bx0; lx <= bx1; lx += 2) {
      var lcx = Math.floor((lx - originX) / D2_CELL)
      var lk = lcx + ',' + lcz
      if (t.walk[lk] || !t.wall[lk]) continue
      if ((Math.abs(lx) + Math.abs(lz)) % 5 !== 0) continue
      var nearWalk = false
      for (var d4 = 0; d4 < 4; d4++) {
        if (t.walk[(lcx + t.dirs[d4][0]) + ',' + (lcz + t.dirs[d4][1])]) nearWalk = true
      }
      if (!nearWalk) continue
      cmds.push('execute in ' + dim + ' run setblock ' + lx + ' ' + (floorY + 3) + ' ' + lz + ' minecraft:sea_lantern')
      lampCount++
    }
  }
  // 灯光 2：空中的隐形光源方块（不挡视线、不挡子弹，保证每个角落无刷怪）
  for (var gz = bz0; gz <= bz1; gz += 8) {
    var gcz = Math.floor((gz - originZ) / D2_CELL)
    for (var gx = bx0; gx <= bx1; gx += 8) {
      var gcx = Math.floor((gx - originX) / D2_CELL)
      var gk = gcx + ',' + gcz
      if (!t.walk[gk]) continue
      cmds.push(
        'execute in ' + dim + ' run setblock ' + gx + ' ' + (floorY + (t.hmap[gk] || 0) + 5) + ' ' + gz + ' minecraft:light[level=15]'
      )
    }
  }
  // 地面指示：出生点金块四周撒一圈萤石
  for (var m2 = 0; m2 < marks.length; m2++) {
    for (var ox = -1; ox <= D2_CELL; ox++) {
      for (var oz2 = -1; oz2 <= D2_CELL; oz2++) {
        if (ox >= 0 && ox <= 1 && oz2 >= 0 && oz2 <= 1) continue
        cmds.push(
          'execute in ' + dim + ' run setblock ' + (marks[m2].x + ox) + ' ' + (marks[m2].y - 1) + ' ' + (marks[m2].z + oz2) + ' minecraft:glowstone'
        )
      }
    }
  }

  return {
    cmds: cmds, floorY: floorY, lamps: lampCount,
    x0: bx0, x1: bx1, z0: bz0, z1: bz1,
    marks: marks
  }
}

ServerEvents.commandRegistry(function (event) {
  var L = event.commands.literal

  function runBuild(ctx, partOnly) {
    var player = ctx.source.player
    if (!player) {
      console.warn('[DUST2] 必须在游戏里执行')
      return 0
    }
    var server = ctx.source.server
    var info
    try {
      info = d2Plan(player)
    } catch (err) {
      player.tell('§c规划失败：' + err)
      console.error('[DUST2] 规划失败: ' + err)
      return 0
    }

    var cmds = info.cmds
    if (partOnly) {
      var originX = Math.floor(player.x) + 4
      var originZ = Math.floor(player.z) + 4
      var boxes = []
      for (var b = 0; b < D2_PART_CELLS.length; b++) {
        var bc = D2_PART_CELLS[b]
        boxes.push([
          originX + bc[0] * D2_CELL - 1,
          originX + (bc[2] + 1) * D2_CELL,
          originZ + bc[1] * D2_CELL - 1,
          originZ + (bc[3] + 1) * D2_CELL
        ])
      }
      cmds = []
      for (var ci = 0; ci < info.cmds.length; ci++) {
        var m = /(?:fill|setblock) (-?\d+) (-?\d+) (-?\d+)(?: (-?\d+) (-?\d+) (-?\d+))?/.exec(info.cmds[ci])
        if (!m) continue
        var cx0 = parseInt(m[1], 10)
        var cz0 = parseInt(m[3], 10)
        var cx1 = m[4] === undefined ? cx0 : parseInt(m[4], 10)
        var cz1 = m[6] === undefined ? cz0 : parseInt(m[6], 10)
        var loX = Math.min(cx0, cx1), hiX = Math.max(cx0, cx1)
        var loZ = Math.min(cz0, cz1), hiZ = Math.max(cz0, cz1)
        for (var bi = 0; bi < boxes.length; bi++) {
          var bx = boxes[bi]
          // 只要与区域框有交叠就保留（避免合并后的长 fill 在边界处被切掉留下缺口）
          if (loX <= bx[1] && hiX >= bx[0] && loZ <= bx[3] && hiZ >= bx[2]) {
            cmds.push(info.cmds[ci])
            break
          }
        }
      }
    }

    var tag = partOnly ? ' A1/B1 通道' : ''
    player.tell(
      '§e正在建造 Dust2 v' + D2_VERSION + tag + '（' + (info.x1 - info.x0 + 1) + '×' + (info.z1 - info.z0 + 1) + ' 格 / ' + cmds.length + ' 条指令），会卡几秒…'
    )
    var ok = 0, fail = 0, firstErr = null
    for (var i = 0; i < cmds.length; i++) {
      try {
        server.runCommandSilent(cmds[i])
        ok++
      } catch (errCmd) {
        fail++
        if (!firstErr) firstErr = String(errCmd)
      }
    }
    player.tell('§a建造完成！§7成功 §f' + ok + '§7 条，失败 §f' + fail + '§7 条。')
    if (firstErr) player.tell('§c首个错误：§7' + firstErr)
    player.tell('§7范围 §fX ' + info.x0 + '~' + info.x1 + '§7，§fZ ' + info.z0 + '~' + info.z1 + '§7，基准 §fY ' + info.floorY)
    if (!partOnly) {
      player.tell('§7地形：§fA 平台+3§7、§fA 坑-2§7、§fB 平台+4§7、§f小道/猫道+2§7、§f短A+2§7、§fVIP 看台+2§7、§f上层隧道+2§7，另有两段斜坡与中路狗洞；新增 §fA1§7（长 A ↔ 中路）/ §fB1§7（B 洞 ↔ 中路）两条抬高隧道，各有需要蹲着通过的矮顶段')
      player.tell('§7灯光：§f' + info.lamps + ' §7盏墙面海晶灯 + 天花板隐形光源 + 出生点萤石圈（晚上也全亮、不挡子弹）')
      for (var mk2 = 0; mk2 < info.marks.length; mk2++) {
        var mk = info.marks[mk2]
        player.tell('§b' + mk.name + '§7：§f' + mk.x + ' ' + mk.y + ' ' + mk.z)
      }
      player.tell('§7传过去：§f/tp ' + info.marks[0].x + ' ' + info.marks[0].y + ' ' + info.marks[0].z + '§7（T）/ §f/tp ' + info.marks[1].x + ' ' + info.marks[1].y + ' ' + info.marks[1].z + '§7（CT）')
      global.mkDust2 = {
        dim: String(player.level.dimension),
        floorY: info.floorY,
        x0: info.x0, x1: info.x1, z0: info.z0, z1: info.z1,
        marks: info.marks
      }
      player.tell('§7想放枪械 AI：§f/mkbots 4§7（会追着你打，§f/mkbots off§7 清除）')
    } else {
      player.tell('§7A1：长 A ↔ 中路；B1：B 洞 ↔ 中路。两处都有 §f+3 / +2§7 的抬高段和 §f1.5 格矮顶§7（必须蹲着过）')
    }
    return 1
  }

  event.register(L('mkdust2').executes(function (ctx) { return runBuild(ctx, false) }).then(L('a1b1').executes(function (ctx) { return runBuild(ctx, true) })))
})
