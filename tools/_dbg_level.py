import gzip, importlib.util
spec = importlib.util.spec_from_file_location('sc', 'tools/_scan_maid_items.py')
m = importlib.util.module_from_spec(spec); spec.loader.exec_module(m)
raw = gzip.decompress(open(r'game\.minecraft\saves\新的世界 (4)\level.dat','rb').read())
root = m.read_root(raw)
print('root keys:', list(root.keys()))
data = root.get('Data', {})
print('Data keys:', list(data.keys())[:20], '... total', len(data))
