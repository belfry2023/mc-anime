import io, collections, os

root = r"C:\Users\belfry\workspaceRE\mc-anime"
p = os.path.join(root, r"game\.minecraft\options.txt")
lines = io.open(p, encoding='utf-8', errors='replace').read().splitlines()

items = []
for ln in lines:
    if not ln.startswith('key_'):
        continue
    rest = ln[4:]
    parts = rest.split(':')
    name = parts[0]
    key = parts[1] if len(parts) > 1 else ''
    mod = parts[2] if len(parts) > 2 else ''
    items.append((name, key, mod))

groups = collections.defaultdict(list)
for name, key, mod in items:
    if key == 'key.keyboard.unknown':
        continue
    groups[(key, mod)].append(name)

print("bindings:", len(items), "| distinct combos:", len(groups))
print()
print("=== REAL conflicts (same key+modifier) ===")
for (key, mod), names in sorted(groups.items()):
    if len(names) < 2:
        continue
    label = key + (('+' + mod) if mod else '')
    print(f"{label:32s} -> " + ", ".join(sorted(n.replace('key.', '') for n in names)))
print()
print("=== 我们的脚本键（供参照）===")
print("右键 = TACZ 开镜/切倍率（脚本）；Ctrl+V = 趴下（tacz crawl）")
