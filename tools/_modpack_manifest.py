import json, io, collections, hashlib, os, glob, sys

root = r"C:\Users\belfry\workspaceRE\mc-anime"
mp_id = sys.argv[2] if len(sys.argv) > 2 else "graphics"
mp_ver = sys.argv[1] if len(sys.argv) > 1 else "20261209.3"
mp_dir = os.path.join(root, "dist", "modpacks")

META = {
    "graphics": {
        "prefix": "mc-anime-modpack-graphics-",
        "title": "光影优化包（Oculus / Embeddium / ModernFix / FerriteCore / EntityCulling + Complementary Reimagined）",
        "notes": "光影支持 + 渲染/内存优化，附 Complementary Reimagined 光影包（选项→视频设置→光影切换）；已移除会导致卡死的击杀特效模组。",
        "files": [
            "game/.minecraft/mods/embeddium-0.3.31+mc1.20.1.jar",
            "game/.minecraft/mods/oculus-mc1.20.1-1.8.0.jar",
            "game/.minecraft/mods/modernfix-forge-5.28.9+mc1.20.1.jar",
            "game/.minecraft/mods/entityculling-forge-1.12.3-mc1.20.1.jar",
            "game/.minecraft/mods/ferritecore-6.0.1-forge.jar",
            "game/.minecraft/config/oculus.properties",
            "game/.minecraft/config/embeddium-options.json",
            "game/.minecraft/shaderpacks/ComplementaryReimagined_r5.10.1.zip",
        ],
    },
    "caves": {
        "prefix": "mc-anime-modpack-caves-",
        "title": "克苏鲁巨物末世包（Alex's Caves + Citadel）",
        "notes": "Alex's Caves：新增六大地底生态（含克苏鲁味「深渊裂谷」海底巨怪），以及哥斯拉式巨兽 Tremorzilla；需 Citadel 前置。新生态只在未生成过的区块出现。",
        "files": [
            "game/.minecraft/mods/alexscaves-2.0.2.jar",
            "game/.minecraft/mods/citadel-2.6.3-1.20.1.jar",
        ],
    },
}

meta = META[mp_id]
zip_path = os.path.join(mp_dir, meta["prefix"] + mp_ver + ".zip")
if not os.path.exists(zip_path):
    raise SystemExit("modpack zip missing: " + zip_path)
size = os.path.getsize(zip_path)
sha = hashlib.sha256(open(zip_path, "rb").read()).hexdigest().upper()

files = list(meta["files"])
for extra in ("game/.minecraft/config/alexscaves-client.toml", "game/.minecraft/config/alexscaves-general.toml", "game/.minecraft/config/citadel-common.toml"):
    if mp_id == "caves" and os.path.exists(os.path.join(root, extra.replace("/", os.sep))):
        files.append(extra)

entry = collections.OrderedDict([
    ("id", mp_id),
    ("title", meta["title"]),
    ("version", mp_ver),
    ("file", os.path.basename(zip_path)),
    ("sha256", sha),
    ("bytes", size),
    ("notes", meta["notes"]),
    ("files", files),
])

p = os.path.join(root, "dist", "update", "mc-anime-update.json")
data = json.load(io.open(p, encoding="utf-8"), object_pairs_hook=collections.OrderedDict)
mps = [m for m in data.get("modpacks", []) if m.get("id") != mp_id]
mps.append(entry)
data["modpacks"] = mps
io.open(p, "w", encoding="utf-8", newline="\n").write(json.dumps(data, ensure_ascii=False, indent=4))

print("build:", data["build"], "| patch:", data.get("patch"), data.get("patch_bytes"))
print("deleted:", data.get("deleted"))
print("modpacks:", [m["id"] + "@" + m["version"] for m in mps])
print("zip:", os.path.basename(zip_path), size, sha[:16])
