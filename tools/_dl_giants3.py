import json
import os
import urllib.request

ROOT = r"C:\Users\belfry\workspaceRE\mc-anime"
OUT = os.path.join(ROOT, "downloads", "giants")
UA = {"User-Agent": "mc-anime-research/1.0"}


def get(url):
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=60) as r:
        return json.load(r)


for slug in ("battle-arts-api", "crackerslib"):
    try:
        vs = get("https://api.modrinth.com/v2/project/%s/version" % slug)
    except Exception as e:
        print(slug, "ERR", e)
        continue
    pick = []
    for v in vs:
        if "forge" in v.get("loaders", []) and "1.20.1" in v.get("game_versions", []):
            pick.append(v)
    print("==", slug, "total", len(vs), "1.20.1-forge", len(pick))
    for v in pick[:6]:
        f = v["files"][0]
        print("   %-16s %-48s %.2fMB" % (v["version_number"], f["filename"], f["size"] / 1048576.0))
    if pick:
        v = pick[0]
        f = v["files"][0]
        dest = os.path.join(OUT, f["filename"])
        if not os.path.exists(dest):
            print("   downloading", f["filename"])
            urllib.request.urlretrieve(f["url"], dest)
