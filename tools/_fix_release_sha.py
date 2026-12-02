import json
import os
import re
import subprocess
import urllib.request

REPO = "belfry2023/mc-anime"
RELEASE_ID = 457882421
NEW_SHA = "D7C8DEE3A32C2B6DA147A5985592A79DCBF16E6F6DE4E5D96D0E194B9773D71E"

cred = subprocess.run(
    ["git", "credential", "fill"],
    input="protocol=https\nhost=github.com\n\n",
    capture_output=True,
    text=True,
    cwd=r"C:\Users\belfry\workspaceRE\mc-anime",
).stdout
token = [l.split("=", 1)[1] for l in cred.splitlines() if l.startswith("password=")][0]

api = f"https://api.github.com/repos/{REPO}/releases/{RELEASE_ID}"


def req(url, method="GET", payload=None):
    data = json.dumps(payload).encode("utf-8") if payload is not None else None
    r = urllib.request.Request(url, data=data, method=method)
    r.add_header("Authorization", f"token {token}")
    r.add_header("Accept", "application/vnd.github+json")
    if data:
        r.add_header("Content-Type", "application/json; charset=utf-8")
    with urllib.request.urlopen(r, timeout=60) as resp:
        return json.loads(resp.read().decode("utf-8"))


rel = req(api)
body = rel["body"]
shas = re.findall(r"[0-9a-fA-F]{64}", body)
print("旧 sha:", shas)
new_body = re.sub(r"[0-9a-fA-F]{64}", NEW_SHA, body)
out = req(api, "PATCH", {"body": new_body})
print("PATCH ok, body len:", len(out["body"]))
print("新 body 里的 sha:", re.findall(r"[0-9a-fA-F]{64}", out["body"]))
