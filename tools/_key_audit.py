import io, re, collections, os

root = r"C:\Users\belfry\workspaceRE\mc-anime"
p = os.path.join(root, r"game\.minecraft\options.txt")
lines = io.open(p, encoding='utf-8', errors='replace').read().splitlines()
keys = {}
for ln in lines:
    m = re.match(r'^key_(.+):(.*)$', ln)
    if not m:
        continue
    name, val = m.group(1), m.group(2).strip()
    keys[name] = val

byval = collections.defaultdict(list)
for name, val in keys.items():
    byval[val].append(name)

print("total key_* entries:", len(keys))
print()
print("=== duplicates (same key -> many actions) ===")
for val, names in sorted(byval.items()):
    if val == 'key.keyboard.unknown' or len(names) < 2:
        continue
    print(val, "->", ", ".join(sorted(names)))
print()
print("=== unbound (unknown) ===")
unk = sorted(n for n, v in keys.items() if v == 'key.keyboard.unknown')
print(len(unk), "entries:", ", ".join(unk[:40]))
