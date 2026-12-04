// priority: 10
// 键位速查：游戏里随时 /mkkeys 看全部自定义键位
// 设计原则：
//   1) 剧情用「主键盘区」（数字键 + 分号），战斗用「小键盘区」，互不干扰
//   2) 移动/射击保持原版习惯（Shift 蹲、右键开镜、Ctrl+V 趴）
//   3) 只吃掉没被别的模组占用的键（J/K/N/M/V/H/G/F 等都被占了，所以交互用分号）

var MKKEYS_ROWS = [
  ['§6—— 剧情（不用打开聊天栏）——§r', ''],
  ['§f数字键 1~9', '§7对话选项（选项出现时才有用）'],
  ['§f分号 ;', '§7交互：跟人说话 / 点亮最近的灯 / 合上簿子 / 站到碑旁选结局'],
  ['§fShift + 分号 ;', '§7潜行交互：在名字簿上落笔，划掉离你最近的村民'],
  ['§f走近 NPC（7 格）', '§7自动开口，不用按键'],
  ['§6—— 女仆小队（小键盘）——§r', ''],
  ['§f小键盘 1 / 2 / 3 / 4', '§7圣女 / 斯塔·柏 / 纸板狐 / 魔法女仆 的大招'],
  ['§fShift + 小键盘 1~4', '§7对应女仆的技能（30 tick 小冷却）'],
  ['§f小键盘 5', '§7集火：准星 40 格内锁敌'],
  ['§f小键盘 6', '§7全队合击（四个大招一起放）'],
  ['§f小键盘 7 / 8 / 9 / 0', '§7停手 / 自动战斗 / 护卫 / 撤退'],
  ['§f小键盘 .', '§7小队状态'],
  ['§6—— 枪械与移动（原版手感）——§r', ''],
  ['§f右键', '§7开镜：点一下开镜，再点切倍率，最高档再点立刻回腰射'],
  ['§fCtrl + V', '§7趴下（蹲或跳起来解除）'],
  ['§fShift', '§7蹲（原版）'],
  ['§6—— 注意事项 ——§r', ''],
  ['§7· 数字键同时会切快捷栏，属正常'],
  ['§7· 打开聊天/背包界面时上面这些键都不触发'],
  ['§7· 小键盘的 Ctrl/Alt 组合留给别的模组，小队只认 Shift']
]

function mkKeysShow(p) {
  for (var i = 0; i < MKKEYS_ROWS.length; i++) {
    var a = MKKEYS_ROWS[i][0]
    var b = MKKEYS_ROWS[i][1]
    p.tell(a + (b ? '  ' + b : ''))
  }
}

ServerEvents.commandRegistry(function (event) {
  var L = event.commands.literal
  event.register(L('mkkeys').executes(function (ctx) {
    try {
      var p = ctx.source.playerOrException
      mkKeysShow(p)
    } catch (err) {
      console.error('[MKKEYS] ' + err)
    }
    return 1
  }))
})
