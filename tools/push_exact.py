# -*- coding: utf-8 -*-
"""把本地 HEAD 的 git tree 精确同步到 GitHub（api.github.com 可达、github.com:443 不通时用）。

会在远端创建一个「与本地 HEAD tree 完全一致」的新提交：
  * 远端有、本地没有的文件 -> 删除（sha=null）
  * 其它不一致的文件 -> 上传 blob 后写入
用法：
  python tools\push_exact.py --msg "提交说明" [--branch main] [--repo belfry2023/mc-anime] [--dry]
"""
import argparse
import base64
import json
import subprocess
import sys
import urllib.error
import urllib.request

ROOT = r"C:\Users\belfry\workspaceRE\mc-anime"


def sh(args, cwd=ROOT):
    p = subprocess.run(args, cwd=cwd, capture_output=True)
    if p.returncode != 0:
        raise SystemExit("命令失败 %s\n%s" % (args, p.stderr.decode("utf-8", "replace")))
    return p.stdout


def token():
    out = subprocess.run(["git", "credential", "fill"],
                         input="protocol=https\nhost=github.com\n\n",
                         capture_output=True, text=True, cwd=ROOT).stdout
    for line in out.splitlines():
        if line.startswith("password="):
            return line.split("=", 1)[1].strip()
    raise SystemExit("拿不到 GitHub token")


def api(tok, method, url, body=None):
    data = None
    if body is not None:
        data = json.dumps(body).encode("utf-8")
    req = urllib.request.Request(url, data=data, method=method, headers={
        "Authorization": "token " + tok,
        "Accept": "application/vnd.github+json",
        "User-Agent": "mc-anime-push-exact",
        "Content-Type": "application/json; charset=utf-8",
    })
    try:
        with urllib.request.urlopen(req, timeout=180) as r:
            return json.loads(r.read().decode("utf-8"))
    except urllib.error.HTTPError as e:
        raise SystemExit("API %s %s -> %s\n%s" % (method, url, e.code, e.read().decode("utf-8", "replace")))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--msg", default="同步本地改动")
    ap.add_argument("--branch", default="main")
    ap.add_argument("--repo", default="belfry2023/mc-anime")
    ap.add_argument("--dry", action="store_true")
    a = ap.parse_args()

    tok = token()
    base = "https://api.github.com/repos/" + a.repo

    local_head = sh(["git", "rev-parse", "HEAD"]).decode().strip()
    ref = api(tok, "GET", "%s/git/ref/heads/%s" % (base, a.branch))
    remote_head = ref["object"]["sha"]
    print("remote head :", remote_head)
    print("local  head :", local_head)
    if remote_head == local_head:
        print("已经一致，无需推送")
        return

    remote_commit = api(tok, "GET", "%s/git/commits/%s" % (base, remote_head))
    remote_tree_sha = remote_commit["tree"]["sha"]
    remote_tree = api(tok, "GET", "%s/git/trees/%s?recursive=1" % (base, remote_tree_sha))
    remote = {e["path"]: e for e in remote_tree["tree"] if e["type"] == "blob"}

    raw = sh(["git", "ls-tree", "-r", "-z", "HEAD"])
    local = {}
    for chunk in raw.split(b"\0"):
        if not chunk:
            continue
        meta, path = chunk.split(b"\t", 1)
        parts = meta.split()
        local[path.decode("utf-8")] = {"mode": parts[0].decode(), "sha": parts[2].decode(), "type": "blob"}

    deletes = sorted(set(remote) - set(local))
    adds = sorted(p for p in local if p not in remote or remote[p]["sha"] != local[p]["sha"])
    print("删除 %d 个，新增/更新 %d 个" % (len(deletes), len(adds)))
    for p in deletes:
        print("   -", p)
    for p in adds:
        print("   +", p)

    if a.dry:
        print("DRY：不写入远端")
        return

    entries = []
    for p in deletes:
        entries.append({"path": p, "mode": remote[p]["mode"], "type": "blob", "sha": None})
    for i, p in enumerate(adds, 1):
        sha = local[p]["sha"]
        blob = sh(["git", "cat-file", "blob", sha])
        r = api(tok, "POST", base + "/git/blobs",
                {"content": base64.b64encode(blob).decode(), "encoding": "base64"})
        entries.append({"path": p, "mode": local[p]["mode"], "type": "blob", "sha": r["sha"]})
        if i % 25 == 0 or i == len(adds):
            print("   blob %d/%d" % (i, len(adds)))

    tree = api(tok, "POST", base + "/git/trees",
               {"base_tree": remote_tree_sha, "tree": entries})
    commit = api(tok, "POST", base + "/git/commits",
                 {"message": a.msg, "tree": tree["sha"], "parents": [remote_head]})
    api(tok, "PATCH", "%s/git/refs/heads/%s" % (base, a.branch),
        {"sha": commit["sha"], "force": False})
    print("已更新 refs/heads/%s -> %s" % (a.branch, commit["sha"]))

    # 校验：新提交的 tree 必须等于本地 HEAD tree
    local_tree = sh(["git", "rev-parse", "HEAD^{tree}"]).decode().strip()
    new_commit = api(tok, "GET", "%s/git/commits/%s" % (base, commit["sha"]))
    ok = new_commit["tree"]["sha"] == local_tree
    print("tree 校验：远端 %s / 本地 %s -> %s" % (new_commit["tree"]["sha"], local_tree, "MATCH" if ok else "MISMATCH"))
    if not ok:
        sys.exit(2)


if __name__ == "__main__":
    main()
