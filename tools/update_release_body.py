# -*- coding: utf-8 -*-
"""更新 GitHub Release 正文：加入国内镜像下载指引。"""
import io, json, os, subprocess, sys

root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
repo = 'belfry2023/mc-anime'
tag = 'v1.0.0'

body = """## 下载（国内可直连，不需要翻墙）

**完整整合包 1.85 GB**（第一次装用这个）：
- 镜像（推荐，实测 ≈4.8 MB/s）：`https://gh-proxy.com/https://github.com/belfry2023/mc-anime/releases/download/v1.0.0/mc-anime-client.zip`
- 备用镜像：把上面的 `gh-proxy.com` 换成 `hk.gh-proxy.com`
- 直连 GitHub 只有 ≈0.12 MB/s，不建议

下载后二选一：
1. 解压 → 双击 `setup.exe` → 回答三个问题（装哪、昵称、内存）；
2. 解压 → 双击 `启动游戏.bat`（手动解压路线）。

校验：`sha256 = F5907E6BCA4F1A69097F25AC3C8C9471DCF38E9487CCB9CB979E380295DF4F78`

## 老用户

双击安装目录里的 `检查更新.bat`（或直接开游戏，启动器会自动提示），只下几 KB~几 MB 的增量补丁；载具内容包（217 MB）会在第一次需要时自动下载。

## 本次更新内容

- 修复「双击没反应、窗口一闪就没」：`启动游戏.bat` 末尾的中文行把 `pause` 吞掉了，窗口直接关闭看不到报错；现在 bat 纯英文、必定停住，启动输出全部写进 `run-log.txt`。
- 启动器新增精简 JDK 检测（jlink 裁剪版会红字直说怎么修）与异常捕获。
- 更新器支持「内容包」：模组包（载具）自动下载安装。
- 载具：Superb Warfare + Frontline Combat Pack（坦克/装甲车/攻击机/直升机/快艇/舰炮）。

## 文件说明

| 文件 | 用途 |
| --- | --- |
| `mc-anime-client.zip` | 完整整合包（1.85 GB，含完整 JDK 17 + 46 mod） |
| `mc-anime-patch-*.zip` | 增量补丁（更新器自动使用，不必手动下） |
| `mc-anime-modpack-vehicles-*.zip` | 载具内容包（更新器自动使用） |
| `setup.exe` / `setup.ps1` | 安装器（和 zip 放同一目录双击） |
| `mc-anime-setup-guide.zip` | 安装指南 |
| `mc-anime-update.json` | 更新清单（更新器读） |
"""

# 取 token
out = subprocess.run(['git', 'credential', 'fill'], input='protocol=https\nhost=github.com\n\n',
                     capture_output=True, text=True, cwd=root)
token = ''
for line in out.stdout.splitlines():
    if line.startswith('password='):
        token = line[len('password='):].strip()
if not token:
    print('取 token 失败'); sys.exit(1)

payload = json.dumps({'body': body, 'name': 'mc-anime 整合包 v1.0.0（1.85 GB 完整包 + 增量更新）'}, ensure_ascii=False)
tmp = os.path.join(root, 'dist', 'release', '_release_body.json')
with io.open(tmp, 'w', encoding='utf-8', newline='\n') as f:
    f.write(payload)
print('正文长度 =', len(body))

# 先取 release id（PATCH 只接受 /releases/{id}）
info_tmp = os.path.join(root, 'dist', 'release', '_release_info.json')
r0 = subprocess.run(['curl.exe', '-sS', '-o', info_tmp, '-H', 'Authorization: token ' + token,
                     '-H', 'User-Agent: dsh',
                     'https://api.github.com/repos/%s/releases/tags/%s' % (repo, tag)],
                    capture_output=True, text=True, cwd=root)
with io.open(info_tmp, 'r', encoding='utf-8') as f:
    rel = json.load(f)
rel_id = rel.get('id')
print('release id =', rel_id)

cmd = ['curl.exe', '-sS', '-o', os.path.join(root, 'dist', 'release', '_release_patch.json'),
       '-w', '%{http_code}', '-X', 'PATCH',
       '-H', 'Authorization: token ' + token,
       '-H', 'User-Agent: dsh',
       '-H', 'Content-Type: application/json; charset=utf-8',
       '--data-binary', '@' + tmp,
       'https://api.github.com/repos/%s/releases/%s' % (repo, rel_id)]
r = subprocess.run(cmd, capture_output=True, text=True, cwd=root)
print('HTTP =', r.stdout.strip())
print((r.stderr or '').strip()[:200])

