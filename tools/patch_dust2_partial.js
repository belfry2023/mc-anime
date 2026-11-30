// 给 dust2.js 增加 /mkdust2 a1b1（只补建 A1/B1 通道，不重铺全图）
const fs = require('fs')
const p = 'C:/Users/belfry/workspaceRE/mc-anime/game/.minecraft/kubejs/server_scripts/dust2.js'
let s = fs.readFileSync(p, 'utf8')

// 1) 新增分区框（格坐标）常量
const anchor = "// ---------- 地形计算 ----------"
if (!s.includes(anchor)) throw new Error('anchor missing')
s = s.replace(
  anchor,
  `// 局部补建用的区域框（格坐标 x1,z1,x2,z2）：/mkdust2 a1b1 只铺这些范围
var D2_PART_CELLS = [
  [46, 32, 58, 37], // A1 通道（含两侧墙）
  [18, 29, 39, 34]  // B1 通道（含两侧墙）
]

` + anchor
)

// 2) 把命令注册改成支持两个子命令
const regStart = s.indexOf("ServerEvents.commandRegistry(function (event) {")
if (regStart < 0) throw new Error('register missing')
const oldReg = s.slice(regStart)
const newReg = `ServerEvents.commandRegistry(function (event) {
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
        var m = /(?:fill|setblock) (-?\\d+) (-?\\d+) (-?\\d+)/.exec(info.cmds[ci])
        if (!m) continue
        var px = parseInt(m[1], 10)
        var pz = parseInt(m[3], 10)
        for (var bi = 0; bi < boxes.length; bi++) {
          var bx = boxes[bi]
          if (px >= bx[0] && px <= bx[1] && pz >= bx[2] && pz <= bx[3]) {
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
`
s = s.slice(0, regStart) + newReg
fs.writeFileSync(p, s, 'utf8')
console.log('patched OK')
