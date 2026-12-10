import hashlib
import json
import os
import urllib.parse
import urllib.request

ROOT = r"C:\Users\belfry\workspaceRE\mc-anime"
OUT = os.path.join(ROOT, "downloads", "giants")
os.makedirs(OUT, exist_ok=True)
UA = {"User-Agent": "mc-anime-research/1.0"}

TARGETS = [
    ("efmcompat", "Epic Fight & Other Mods Weapons Compat"),
    ("crackers-wither-storm-mod", "Cracker's Wither Storm Mod"),
    ("eldritch-end", "Eldritch End"),
]


def get(url):
    req = urllib.request.Request(url, headers=UA)
    with urllib.request.urlopen(req, timeout=60) as r:
        return json.load(r)


for slug, title in TARGETS:
    vs = get("https://api.modrinth.com/v2/project/%s/version?loaders=%s&game_versions=%s"
             % (slug, urllib.parse.quote('["forge"]'), urllib.parse.quote('["1.20.1"]')))
    if not vs:
        print(slug, "NO 1.20.1 FORGE VERSION")
        continue
    v = vs[0]
    f = v["files"][0]
    dest = os.path.join(OUT, f["filename"])
    if not os.path.exists(dest) or os.path.getsize(dest) != f["size"]:
        print("downloading", f["filename"], round(f["size"] / 1048576.0, 1), "MB")
        urllib.request.urlretrieve(f["url"], dest)
    data = open(dest, "rb").read()
    sha = hashlib.sha1(data).hexdigest()
    ok = sha == f["hashes"].get("sha1")
    print("== %s | %s | %.1fMB | sha1 %s | deps: %s"
          % (title, f["filename"], len(data) / 1048576.0, "OK" if ok else "MISMATCH",
             [(d.get("project_id"), d.get("dependency_type")) for d in v.get("dependencies", [])]))
