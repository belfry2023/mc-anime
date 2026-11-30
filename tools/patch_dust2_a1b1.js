// 给 dust2.js 加 A1 / B1 立体快速转点通道（v4）
const fs = require('fs')
const p = 'C:/Users/belfry/workspaceRE/mc-anime/game/.minecraft/kubejs/server_scripts/dust2.js'
let s = fs.readFileSync(p, 'utf8')

function must(cond, msg) {
  if (!cond) {
    console.error('PATCH FAILED: ' + msg)
    process.exit(1)
  }
}

// 1) 版本号
must(s.includes('var D2_VERSION = 3'), 'D2_VERSION')
s = s.replace('var D2_VERSION = 3', 'var D2_VERSION = 4')

// 2) 新通道走道矩形
const rectAnchor = "  [8, 45, 26, 60]    // B 点\n]"
must(s.includes(rectAnchor), 'rect anchor')
s = s.replace(
  rectAnchor,
  "  [8, 45, 26, 60],   // B 点\n  [47, 33, 55, 36],  // A1 转点通道（长 A ↔ 中路，抬高的隧道）\n  [19, 30, 37, 33]   // B1 转点通道（B 洞 ↔ 中路，先上后下）\n]"
)

// 3) 平台与斜坡
const platAnchor = "  [57, 33, 62, 37, -2]   // A 坑（长 A 里的下凹地）\n]"
must(s.includes(platAnchor), 'platform anchor')
s = s.replace(
  platAnchor,
  "  [57, 33, 62, 37, -2],  // A 坑（长 A 里的下凹地）\n  [50, 33, 52, 36, 3],   // A1 通道中段抬高\n  [23, 30, 25, 33, 2]    // B1 通道中段抬高\n]"
)

const rampAnchor = "  [57, 36, 62, 39, 'z', -2, 0]   // A 坑 → 长 A\n]"
must(s.includes(rampAnchor), 'ramp anchor')
s = s.replace(
  rampAnchor,
  "  [57, 36, 62, 39, 'z', -2, 0], // A 坑 → 长 A\n  [47, 33, 49, 36, 'x', 0, 3],   // A1：中路 → 抬高段\n  [53, 33, 55, 36, 'x', 3, 0],   // A1：抬高段 → 长 A\n  [19, 30, 22, 33, 'x', 0, 2],   // B1：B 洞 → 抬高段\n  [26, 30, 29, 33, 'x', 2, 0]    // B1：抬高段 → 下层\n]"
)

// 4) 需要蹲着通过的矮顶区（矩形）
const holeAnchor = "var D2_HOLES = [\n  [42, 36], [43, 36]\n]"
must(s.includes(holeAnchor), 'holes anchor')
s = s.replace(
  holeAnchor,
  "var D2_HOLES = [\n  [42, 36], [43, 36]\n]\n\n// 蹲行区（矩形，净高 1.5 格，站着过不去）：[x1, z1, x2, z2]\nvar D2_CRAWL = [\n  [51, 33, 52, 36], // A1 抬高段上的矮顶\n  [24, 30, 25, 33], // B1 抬高段上的矮顶\n  [31, 30, 32, 33]  // B1 下层第二段矮顶\n]"
)

// 5) d2Terrain 里把蹲行区标成 walk + hole
const holeLoop = `  // 狗洞
  var hole = {}
  for (i = 0; i < D2_HOLES.length; i++) {
    var kh = D2_HOLES[i][0] + ',' + D2_HOLES[i][1]
    walk[kh] = true
    if (hmap[kh] === undefined) hmap[kh] = 0
    hole[kh] = true
  }`
must(s.includes(holeLoop), 'hole loop')
s = s.replace(
  holeLoop,
  holeLoop +
    `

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
  }`
)

// 6) 命令提示文案
must(s.includes("另有两段斜坡与中路狗洞"), 'terrain msg')
s = s.replace(
  "另有两段斜坡与中路狗洞",
  "另有两段斜坡与中路狗洞；新增 §fA1§7（长 A ↔ 中路）/ §fB1§7（B 洞 ↔ 中路）两条抬高隧道，各有需要蹲着通过的矮顶段"
)

fs.writeFileSync(p, s, 'utf8')
console.log('patched OK')
