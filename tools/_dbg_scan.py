import sys
sys.path.insert(0, 'tools')
import importlib.util
spec = importlib.util.spec_from_file_location('sc', 'tools/_scan_maid_items.py')
m = importlib.util.module_from_spec(spec); spec.loader.exec_module(m)
p = r'game\.minecraft\saves\新的世界 (4)\region\r.-1.-1.mca'
n = 0; ids = {}
for ch in m.iter_chunks(p):
    n += 1
    ents = ch.get('Entities') or ch.get('entities') or []
    for e in ents:
        if isinstance(e, dict):
            ids[e.get('id')] = ids.get(e.get('id'), 0) + 1
print('chunks parsed:', n)
for k, v in sorted(ids.items(), key=lambda kv: -kv[1])[:15]:
    print(v, k)
