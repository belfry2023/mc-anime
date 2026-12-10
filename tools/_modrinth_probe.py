import json
import sys
import urllib.request
import urllib.parse

UA = {"User-Agent": "mc-anime-research/1.0"}


def get(url):
    req = urllib.request.Request(url, headers=UA)
    with urllib.request.urlopen(req, timeout=40) as r:
        return json.load(r)


def search(q, limit=8, facets=None):
    url = "https://api.modrinth.com/v2/search?query=%s&limit=%d" % (urllib.parse.quote(q), limit)
    if facets:
        url += "&facets=" + urllib.parse.quote(facets)
    return get(url)


def project(slug):
    return get("https://api.modrinth.com/v2/project/" + slug)


def forge_1201_versions(slug):
    vs = get("https://api.modrinth.com/v2/project/%s/version?loaders=%s&game_versions=%s"
             % (slug, urllib.parse.quote('["forge"]'), urllib.parse.quote('["1.20.1"]')))
    return vs


mode = sys.argv[1]
if mode == "search":
    q = sys.argv[2]
    lim = int(sys.argv[3]) if len(sys.argv) > 3 else 8
    d = search(q, lim)
    print("hits:", d.get("total_hits"))
    for h in d.get("hits", []):
        print("  %-44s DL=%-9d %s" % (h["title"][:44], h["downloads"], h["slug"]))
elif mode == "check":
    for slug in sys.argv[2:]:
        try:
            p = project(slug)
        except Exception as e:
            print(slug, "ERR", e)
            continue
        try:
            vs = forge_1201_versions(slug)
        except Exception as e:
            print(slug, "versions ERR", e)
            continue
        print("== %s (%s) DL=%d" % (p["title"], slug, p["downloads"]))
        print("   desc:", (p.get("description") or "")[:150])
        for v in vs[:3]:
            f = v["files"][0]
            print("   v%-22s %6.1fMB  %s" % (v["version_number"][:22], f["size"] / 1048576.0, f["filename"]))
