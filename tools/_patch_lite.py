# -*- coding: utf-8 -*-
"""插入 /mklite 低配守卫与节流（幂等）。"""
import io, os, sys

BASE = os.path.join('game', '.minecraft', 'kubejs')
SS = os.path.join(BASE, 'server_scripts')
MARK = '// [MKPERF-LITE]'

# (file, 在该行之后插入守卫)
GUARD_AFTER = [
    ('dust2_bots.js', 'ServerEvents.tick(function (event) {', '  if (global.mkLite === true) return ' + MARK),
    ('wave.js', 'ServerEvents.tick(function (ev) {', '  if (global.mkLite === true) return ' + MARK),
    ('siege.js', 'ServerEvents.tick(function (event) {', 'if (global.mkLite === true) return ' + MARK),
    ('giants.js', 'ServerEvents.tick((event) => {', '  if (global.mkLite === true) return ' + MARK),
    ('mkw.js', 'ServerEvents.tick(function (event) {', '  if (global.mkLite === true) return ' + MARK),
    ('maid_build.js', 'ServerEvents.tick(function (event) {', '  if (global.mkLite === true) return ' + MARK),
    ('tacz_zoom.js', '      if (!players || players.isEmpty()) return',
     '      if (global.mkLite === true && server.tickCount % 2 !== 0) return ' + MARK),
]

# (file, 原文, 新文)
REPLACE = [
    ('squad_support.js',
     'if (ev.server.tickCount % 10 === 0) survey(ev.server)',
     'if (ev.server.tickCount % (global.mkLite === true ? 40 : 10) === 0) survey(ev.server) ' + MARK),
    ('squad_combo.js',
     'server.tickCount % 5 !== 0',
     'server.tickCount % (global.mkLite === true ? 10 : 5) !== 0'),
    ('snipe.js',
     'server.tickCount % 20 !== 0',
     'server.tickCount % (global.mkLite === true ? 40 : 20) !== 0'),
    ('army.js',
     'server.tickCount % 200 !== 0',
     'server.tickCount % (global.mkLite === true ? 400 : 200) !== 0'),
    ('build.js',
     'server.tickCount % 20 !== 0',
     'server.tickCount % (global.mkLite === true ? 40 : 20) !== 0'),
]


def path(f):
    return os.path.join(SS, f)


def load(f):
    with io.open(path(f), 'r', encoding='utf-8') as fh:
        return fh.read()


def save(f, text):
    with io.open(path(f), 'w', encoding='utf-8', newline='') as fh:
        fh.write(text)


def insert_guards():
    for f, anchor, guard in GUARD_AFTER:
        text = load(f)
        if MARK in text:
            print('  skip (already guarded): %s' % f)
            continue
        lines = text.split('\n')
        hits = [i for i, ln in enumerate(lines) if anchor in ln]
        if len(hits) != 1:
            print('  !! %s: anchor hits=%d' % (f, len(hits)))
            continue
        i = hits[0]
        lines.insert(i + 1, guard)
        save(f, '\n'.join(lines))
        print('  guard -> %s @%d' % (f, i + 2))


def apply_replace():
    for f, old, new in REPLACE:
        text = load(f)
        n = text.count(old)
        if n == 0:
            if MARK in text:
                print('  skip (already patched): %s' % f)
                continue
            print('  !! %s: pattern not found: %s' % (f, old))
            continue
        if n > 1:
            print('  !! %s: pattern appears %d times: %s' % (f, n, old))
            continue
        save(f, text.replace(old, new))
        print('  cadence -> %s (%s)' % (f, old[:40]))


if __name__ == '__main__':
    print('[1] tick guards')
    insert_guards()
    print('[2] cadence throttle')
    apply_replace()
    print('done')
