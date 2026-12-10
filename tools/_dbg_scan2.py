import importlib.util
spec = importlib.util.spec_from_file_location('sc', 'tools/_scan_maid_items.py')
m = importlib.util.module_from_spec(spec); spec.loader.exec_module(m)
p = r'game\.minecraft\saves\新的世界 (4)\entities\r.-1.-1.mca'
n = 0
for ch in m.iter_chunks(p):
    n += 1
    if n <= 3:
        print('chunk', n, 'keys:', list(ch.keys())[:12])
    ents = ch.get('Entities') or ch.get('entities') or []
    if n <= 3:
        print('   entities:', len(ents), [e.get('id') for e in ents if isinstance(e, dict)][:8])
print('chunks parsed:', n)
