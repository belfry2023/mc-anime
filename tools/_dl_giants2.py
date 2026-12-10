import hashlib
import json
import os
import urllib.parse
import urllib.request

ROOT = r"C:\Users\belfry\workspaceRE\mc-anime"
OUT = os.path.join(ROOT, "downloads", "giants")
os.makedirs(OUT, exist_ok=True)
UA = {"User-Agent": "mc-anime-research/1.0"}
INSTALLED_OK_SLUGS = {"epic-fight", "epicysm", "geckolib", "player-animation-lib"}

TARGETS = [
    "weapons-of-miracles",
    "battle-arts",
    "azurelib",
    "necronomicon",
]


def get(url):
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=60) as r:
        return json.load(r)


def resolve(ids):
    if not ids:
        return {}
    u = "https://api.modrinth.com/v2/projects?ids=" + urllib.parse.quote(json.dumps(ids))
    return {p["id"]: p for p in get(u)}


for slug in TARGETS:
    vs = get("https://api.modrinth.com/v2/project/%s/version?loaders=%s&game_versions=%s"
             % (slug, urllib.parse.quote('["forge"]'), urllib.parse.quote('["1.20.1"]')))
    if not vs:
        print(slug, "NO 1.20.1 FORGE")
        continue
    v = vs[0]
    f = v["files"][0]
    dest = os.path.join(OUT, f["filename"])
    if not os.path.exists(dest) or os.path.getsize(dest) != f["size"]:
        print("downloading", f["filename"])
        urllib.request.urlretrieve(f["url"], dest)
    data = open(dest, "rb").read()
    ok = hashlib.sha1(data).hexdigest() == f["hashes"].get("sha1")
    ids = [d["project_id"] for d in v.get("dependencies", []) if d.get("dependency_type") == "required"]
    proj = resolve(ids)
    print("== %-28s %-45s %6.1fMB %s deps=%s"
          % (slug, f["filename"], len(data) / 1048576.0, "sha1-OK" if ok else "SHA1-BAD",
             [(p["title"], p["slug"]) for p in proj.values()] or "none"))
