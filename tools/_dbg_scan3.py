import importlib.util
spec = importlib.util.spec_from_file_location('sc', 'tools/_scan_maid_items.py')
m = importlib.util.module_from_spec(spec); spec.loader.exec_module(m)
p = r'game\.minecraft\saves\新的世界 (4)\entities\r.-1.-1.mca'
n = 0
for ch in m.iter_chunks(p):
    n += 1
    ents = ch.get('Entities') or []
    if ents:
        print('chunk', n, 'root-type', type(ents).__name__, 'len', len(ents))
        e = ents[0]
        print('  entity type:', type(e).__name__, 'keys:', list(e.keys())[:15] if isinstance(e, dict) else e)
        break
