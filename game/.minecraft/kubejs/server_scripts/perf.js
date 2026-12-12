// perf.js —— 低配模式开关（/mklite）
//
// 目的：给配置较弱的机器（比如朋友的电脑）一个「一键关掉所有非必要后台循环」的开关。
// 打开后：CS 机器人、尸潮、攻防、凋灵风暴播报、战争炮击、女仆施工等「玩法脚本」的后台
// tick 会直接 return，不再每 tick 扫实体；核心战斗/救援/键位逻辑不受影响。
//
// 用法：/mklite on   /mklite off   /mklite status
// 状态存在存档 persistentData 里，重进世界仍然生效。
var MK_LITE_KEY = 'mkLite'

function mkLiteApply(server, val) {
    global.mkLite = !!val
    try { server.persistentData.putBoolean(MK_LITE_KEY, global.mkLite) } catch (err) {}
    try { console.info('[MKPERF] lite = ' + global.mkLite) } catch (errLog) {}
}

ServerEvents.loaded(function (event) {
    try {
        global.mkLite = !!event.server.persistentData.getBoolean(MK_LITE_KEY)
    } catch (err) {
        global.mkLite = false
    }
    console.info('[MKPERF] lite = ' + global.mkLite)
})

ServerEvents.commandRegistry(function (event) {
    var L = event.commands.literal

    event.register(L('mklite').executes(function (ctx) {
        var p = ctx.source.playerOrException
        p.tell(Text.of('§7[MK] 低配模式：' + (global.mkLite ? '§a开启' : '§c关闭') + '§7（/mklite on|off）'))
        return 1
    }).then(L('on').executes(function (ctx) {
        mkLiteApply(ctx.source.server, true)
        ctx.source.playerOrException.tell(Text.of('§a[MK] 低配模式已开启：已关闭 CS 机器人 / 尸潮 / 攻防 / 战争炮击 / 女仆施工 / 凋灵风暴播报 等后台循环。'))
        return 1
    })).then(L('off').executes(function (ctx) {
        mkLiteApply(ctx.source.server, false)
        ctx.source.playerOrException.tell(Text.of('§e[MK] 低配模式已关闭：全部玩法脚本恢复。'))
        return 1
    })).then(L('status').executes(function (ctx) {
        var p = ctx.source.playerOrException
        p.tell(Text.of('§7[MK] 低配模式：' + (global.mkLite ? '§a开启' : '§c关闭')))
        return 1
    })))
})
