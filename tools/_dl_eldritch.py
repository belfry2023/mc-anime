import json
import os
import urllib.request
import zipfile

ROOT = r"C:\Users\belfry\workspaceRE\mc-anime"
OUT = os.path.join(ROOT, "downloads", "giants")
UA = {"User-Agent": "mc-anime-research/1.0"}


def get(url):
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=60) as r:
        return json.load(r)


vs = get("https://api.modrinth.com/v2/project/eldritch-end/version")
cands = [v for v in vs if "forge" in v.get("loaders", []) and "1.20.1" in v.get("game_versions", [])]
for v in cands:
    f = v["files"][0]
    path = os.path.join(OUT, f["filename"])
    if not os.path.exists(path):
        print("downloading", f["filename"])
        urllib.request.urlretrieve(f["url"], path)
    with zipfile.ZipFile(path) as z:
        names = z.namelist()
        has_toml = [n for n in names if n.endswith("mods.toml")]
        has_fabric = "fabric.mod.json" in names
        print("==", v["version_number"], f["filename"], "mods.toml:", has_toml, "fabric:", has_fabric)
        if has_toml:
            txt = z.read(has_toml[0]).decode("utf-8", "replace")
            deps = [l.strip() for l in txt.splitlines() if "modId" in l or "versionRange" in l or "mandatory" in l]
            print("   ", deps[:12])
