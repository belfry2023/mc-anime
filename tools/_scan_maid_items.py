# -*- coding: utf-8 -*-
"""扫描存档 region 文件里的女仆实体，打印她们手上/背包里的物品 id。
用途：确认闪退女仆身上是否真的拿着 wom: 武器（crash-2026-12-10_19.54.46）。
"""
import io
import os
import struct
import sys
import zlib

TAG_END = 0
TAG_BYTE = 1
TAG_SHORT = 2
TAG_INT = 3
TAG_LONG = 4
TAG_FLOAT = 5
TAG_DOUBLE = 6
TAG_BYTE_ARRAY = 7
TAG_STRING = 8
TAG_LIST = 9
TAG_COMPOUND = 10
TAG_INT_ARRAY = 11
TAG_LONG_ARRAY = 12


class Reader:
    def __init__(self, data):
        self.d = data
        self.i = 0

    def u1(self):
        v = self.d[self.i]
        self.i += 1
        return v

    def u2(self):
        v = struct.unpack_from('>H', self.d, self.i)[0]
        self.i += 2
        return v

    def i4(self):
        v = struct.unpack_from('>i', self.d, self.i)[0]
        self.i += 4
        return v

    def i8(self):
        v = struct.unpack_from('>q', self.d, self.i)[0]
        self.i += 8
        return v

    def f4(self):
        v = struct.unpack_from('>f', self.d, self.i)[0]
        self.i += 4
        return v

    def f8(self):
        v = struct.unpack_from('>d', self.d, self.i)[0]
        self.i += 8
        return v

    def s(self):
        n = self.u2()
        v = self.d[self.i:self.i + n].decode('utf-8', 'replace')
        self.i += n
        return v

    def payload(self, tag):
        if tag == TAG_BYTE:
            v = self.u1()
            return v - 256 if v > 127 else v
        if tag == TAG_SHORT:
            return self.u2()
        if tag == TAG_INT:
            return self.i4()
        if tag == TAG_LONG:
            return self.i8()
        if tag == TAG_FLOAT:
            return self.f4()
        if tag == TAG_DOUBLE:
            return self.f8()
        if tag == TAG_BYTE_ARRAY:
            n = self.i4()
            v = self.d[self.i:self.i + n]
            self.i += n
            return v
        if tag == TAG_STRING:
            return self.s()
        if tag == TAG_LIST:
            inner = self.u1()
            n = self.i4()
            return [self.payload(inner) for _ in range(n)]
        if tag == TAG_COMPOUND:
            out = {}
            while True:
                t = self.u1()
                if t == TAG_END:
                    return out
                name = self.s()
                out[name] = self.payload(t)
        if tag == TAG_INT_ARRAY:
            n = self.i4()
            v = struct.unpack_from('>%di' % n, self.d, self.i)
            self.i += 4 * n
            return list(v)
        if tag == TAG_LONG_ARRAY:
            n = self.i4()
            v = struct.unpack_from('>%dq' % n, self.d, self.i)
            self.i += 8 * n
            return list(v)
        raise ValueError('unknown tag %d at %d' % (tag, self.i))


def read_root(raw):
    r = Reader(raw)
    t = r.u1()
    if t != TAG_COMPOUND:
        raise ValueError('root not compound: %d' % t)
    r.s()
    return r.payload(TAG_COMPOUND)


def iter_chunks(path):
    with open(path, 'rb') as f:
        data = f.read()
    if len(data) < 8192:
        return
    for idx in range(1024):
        off = (data[idx * 4] << 16) | (data[idx * 4 + 1] << 8) | data[idx * 4 + 2]
        cnt = data[idx * 4 + 3]
        if off == 0 or cnt == 0:
            continue
        start = off * 4096
        if start + 5 > len(data):
            continue
        length = struct.unpack_from('>i', data, start)[0]
        comp = data[start + 4]
        payload = data[start + 5:start + 4 + length]
        try:
            if comp == 1:
                raw = zlib.decompress(payload, 15 + 32)
            elif comp == 2:
                raw = zlib.decompress(payload)
            elif comp == 3:
                raw = payload
            else:
                continue
        except Exception:
            continue
        try:
            yield read_root(raw)
        except Exception:
            continue


def item_ids(stack):
    out = []
    if not isinstance(stack, dict):
        return out
    sid = stack.get('id')
    if isinstance(sid, str):
        out.append(sid)
    return out


def main():
    region = sys.argv[1]
    want = sys.argv[2] if len(sys.argv) > 2 else 'touhou_little_maid:maid'
    hits = 0
    for chunk in iter_chunks(region):
        ents = chunk.get('Entities') or chunk.get('entities')
        if not isinstance(ents, list):
            continue
        for e in ents:
            if not isinstance(e, dict):
                continue
            eid = e.get('id')
            if not isinstance(eid, str):
                continue
            if want not in eid:
                continue
            hits += 1
            pos = e.get('Pos')
            name = ''
            cn = e.get('CustomName')
            if isinstance(cn, str):
                name = cn
            items = []
            for key in ('HandItems', 'ArmorItems'):
                for st in (e.get(key) or []):
                    items += item_ids(st)
            for key in ('Inventory', 'NeoForgeData', 'ForgeData'):
                v = e.get(key)
                if isinstance(v, list):
                    for st in v:
                        items += item_ids(st)
                elif isinstance(v, dict):
                    for sub in v.values():
                        if isinstance(sub, list):
                            for st in sub:
                                items += item_ids(st)
            wom = [i for i in items if i.startswith('wom:')]
            flag = '  <<< WOM!' if wom else ''
            print('maid pos=%s name=%r items=%s%s' % (
                [round(x, 1) for x in (pos or [])][:3], name, items[:8], flag))
    print('total maids scanned: %d' % hits)


if __name__ == '__main__':
    main()
