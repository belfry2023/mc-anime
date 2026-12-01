# -*- coding: utf-8 -*-
"""更新 GitHub Release 正文（v1.0.0）：以阿里云 OSS 直链为主，加入一键安装。"""
import json
import os
import subprocess
import sys
import urllib.request

REPO = 'belfry2023/mc-anime'
TAG = 'v1.0.0'
OSS = 'https://mc-anime.oss-cn-hangzhou.aliyuncs.com'
SHA = '6D875E403CC0A27FE5A2265018D53A10B77F3471598F58531B42843734F9F02D'

BODY = """## 一键安装（推荐，最省事）

下载这一个文件，双击就行：

**{oss}/oneclick.bat**

它会自动完成：下载整包（1.85 GB，有进度条、断点续传）→ 校验 sha256 → 解压 → 问昵称和内存 → 建桌面快捷方式 → 启动游戏。
你只需要：**双击 → 回车两次 → 输入昵称**。

## 手动安装（想自己选目录 / 用图形安装器）

| 文件 | 直链 |
| --- | --- |
| 完整整合包（1.85 GB） | `{oss}/mc-anime-client.zip` |
| 安装器 | `{oss}/setup.exe` |
| 安装器脚本（必须和 setup.exe 同目录） | `{oss}/setup.ps1` |
| 图文安装说明 | `{oss}/安装说明.txt` |

两条路线任选：
1. 解压 → 双击 `setup.exe` → 回答三个问题（装哪、昵称、内存）
2. 解压 → 双击 `启动游戏.bat`（手动解压路线）

`sha256 = {sha}`

## 已有整合包的老用户

直接开游戏（或双击 `检查更新.bat`），启动器会提示「现在更新吗？(Y/n)」，按 `y` 即可。
更新器取源顺序：**阿里云 OSS → GitHub 镜像 → 直连**，只下几 KB 的增量补丁；载具内容包（217 MB）第一次需要时自动下载。

## 本次更新内容

- 更新源改为**阿里云 OSS 优先**（国内直连、带进度条、支持断点续传），GitHub 镜像自动兜底
- 新增**一键安装 `oneclick.bat`**：单文件完成下载 + 安装 + 建快捷方式
- 修复「双击没反应、窗口一闪就没」：`启动游戏.bat` 改为 GBK + 真正的 `pause`，启动输出同时写入 `run-log.txt`
- 启动器新增精简 JDK 检测（jlink 裁剪版会红字提示怎么修）与异常捕获
- 更新器支持「内容包」：模组包（载具）自动下载安装
- 载具：Superb Warfare + Frontline Combat Pack（坦克 / 装甲车 / 攻击机 / 直升机 / 快艇 / 舰炮）

## 文件说明

| 文件 | 用途 |
| --- | --- |
| `mc-anime-client.zip` | 完整整合包（1.85 GB，含完整 JDK 17 + 46 个 mod） |
| `mc-anime-patch-*.zip` | 增量补丁（更新器自动使用，不必手动下） |
| `mc-anime-modpack-vehicles-*.zip` | 载具内容包（更新器自动使用） |
| `oneclick.bat` / `install.ps1` | 一键安装 |
| `setup.exe` / `setup.ps1` | 安装器（和 zip 放同一目录双击） |
| `mc-anime-update.json` | 更新清单 |

## 备用下载（OSS 万一不可用）

- 镜像：`https://gh-proxy.com/https://github.com/belfry2023/mc-anime/releases/download/v1.0.0/mc-anime-client.zip`
- 直连 GitHub 约 0.12 MB/s，只作最后手段
""".format(oss=OSS, sha=SHA)


def token():
    cred = subprocess.run(
        ['git', 'credential', 'fill'],
        input='protocol=https\nhost=github.com\n\n',
        capture_output=True, text=True, check=True,
    ).stdout
    for line in cred.splitlines():
        if line.startswith('password='):
            return line.split('=', 1)[1].strip()
    raise SystemExit('无法从 git credential 取得 token')


def api(url, method='GET', data=None, tok=None):
    req = urllib.request.Request(url, method=method)
    req.add_header('Authorization', 'token ' + tok)
    req.add_header('User-Agent', 'mc-anime-release-updater')
    req.add_header('Accept', 'application/vnd.github+json')
    body = None
    if data is not None:
        body = json.dumps(data).encode('utf-8')
        req.add_header('Content-Type', 'application/json; charset=utf-8')
    with urllib.request.urlopen(req, body, timeout=60) as resp:
        return json.loads(resp.read().decode('utf-8'))


def main():
    tok = token()
    rel = api('https://api.github.com/repos/{}/releases/tags/{}'.format(REPO, TAG), tok=tok)
    rid = rel['id']
    print('release id =', rid, ' 当前正文长度 =', len(rel.get('body') or ''))
    name = 'mc-anime 整合包 v1.0.0（一键安装 + 阿里云直连下载）'
    out = api(
        'https://api.github.com/repos/{}/releases/{}'.format(REPO, rid),
        method='PATCH',
        data={'name': name, 'body': BODY},
        tok=tok,
    )
    print('已更新：name =', out['name'])
    print('正文长度 =', len(out.get('body') or ''))
    print('包含 oneclick.bat =', 'oneclick.bat' in (out.get('body') or ''))
    print('包含 sha256 =', SHA in (out.get('body') or ''))


if __name__ == '__main__':
    main()
