import io, re, os

root = r"C:\Users\belfry\workspaceRE\mc-anime"
p = os.path.join(root, r"game\.minecraft\options.txt")
lines = io.open(p, encoding='utf-8', errors='replace').read().splitlines()

odd = []
for ln in lines:
    if not ln.startswith('key_'):
        continue
    rest = ln[4:]
    if ':' not in rest:
        odd.append(ln)
        continue
    name, val = rest.split(':', 1)
    if not val.startswith('key.') and not val.startswith('mouse.'):
        odd.append(ln)

print("lines:", len(lines), "odd:", len(odd))
for ln in odd:
    print("  RAW:", ln)
