# -*- coding: utf-8 -*-
"""打包：把逆向成果做成可直接交付的压缩包。

产物：
  ADu-Reverse-1.5.3.zip          主包（报告 + 源码 + 工具 + 证据索引）
  ADu-Reverse-1.5.3-extras.zip   大件（原版 asar + REA 完整证据）
  SHA256SUMS.txt                 两个包的校验值
"""
import os, shutil, json, hashlib, zipfile, time, sys

WS = r"C:\AI Video Studio工程参考"
PRESERVED = os.path.join(WS, "ADu-preserved")
PKG_ROOT = os.path.join(WS, "_pkg")
NAME = "ADu-Reverse-1.5.3"
PKG = os.path.join(PKG_ROOT, NAME)
OUT = os.path.join(WS, "package")

BIG_ASAR = os.path.join(PRESERVED, "_asar", "app.asar.original")
BIG_EVID = [
    os.path.join(WS, "_rea_out", "main.evidence.json"),
    os.path.join(WS, "_rea_out", "runtime.evidence.json"),
]

REPORTS = [
    ("ADu逆向-底层逻辑拆解.md", "01-底层逻辑拆解.md"),
    ("ADu逆向-REA第二轮.md", "02-REA第二轮.md"),
    ("ADu逆向-全量总报告.md", "03-全量总报告.md"),
    ("ADu逆向-底裤版.md", "04-底裤版.md"),
    ("ADu逆向-全量清单.md", "05-全量清单.md"),
]
TOOLS = ["_rea_asar.py", "_rea_out/atlas.py", "_rea_out/atlas_md.py",
         "_rea_out/preserve.py", "_rea_out/manifest.py", "_rea_out/map_backend.py",
         "_rea_out/dump_db.py", "_rea_out/preserve.py"]
EVIDENCE = ["_rea_out/atlas.json", "_rea_out/backend_map.json",
            "_rea_out/exposure2.json", "_rea_out/capture.json"]


def rm(p):
    if os.path.isdir(p):
        shutil.rmtree(p, ignore_errors=True)
    elif os.path.isfile(p):
        os.remove(p)


def sha256(p, buf=1 << 20):
    h = hashlib.sha256()
    with open(p, "rb") as f:
        while True:
            b = f.read(buf)
            if not b:
                break
            h.update(b)
    return h.hexdigest()


def build_tree():
    rm(PKG_ROOT)
    os.makedirs(PKG)
    for sub in ("reports", "tools", "evidence", "source"):
        os.makedirs(os.path.join(PKG, sub))

    # 报告
    for src, dst in REPORTS:
        p = os.path.join(WS, src)
        if os.path.isfile(p):
            shutil.copy2(p, os.path.join(PKG, "reports", dst))

    # 工具
    seen = set()
    for t in TOOLS:
        p = os.path.join(WS, t)
        if os.path.isfile(p) and t not in seen:
            seen.add(t)
            shutil.copy2(p, os.path.join(PKG, "tools", os.path.basename(t)))

    # 证据
    for e in EVIDENCE:
        p = os.path.join(WS, e)
        if os.path.isfile(p):
            shutil.copy2(p, os.path.join(PKG, "evidence", os.path.basename(e)))

    # 源码：ADu-preserved 全部，排除 app.asar 原件
    n = 0
    for dp, dns, fns in os.walk(PRESERVED):
        for fn in fns:
            sp = os.path.join(dp, fn)
            if os.path.abspath(sp) == os.path.abspath(BIG_ASAR):
                continue
            rel = os.path.relpath(sp, PRESERVED)
            dst = os.path.join(PKG, "source", rel)
            os.makedirs(os.path.dirname(dst), exist_ok=True)
            shutil.copy2(sp, dst)
            n += 1
    print(f"source: {n} 文件")

    # 包内 MANIFEST（相对包根重算）
    rows, total = [], 0
    for dp, dns, fns in os.walk(PKG):
        for fn in fns:
            p = os.path.join(dp, fn)
            if fn in ("MANIFEST.json", "SHA256SUMS.txt"):
                continue
            s = os.path.getsize(p)
            total += s
            rows.append({"path": os.path.relpath(p, PKG).replace("\\", "/"),
                         "bytes": s, "sha256": sha256(p)})
    rows.sort(key=lambda r: r["path"])
    man = {"package": NAME, "generated": time.strftime("%Y-%m-%dT%H:%M:%S"),
           "subject": "ADu Director 1.5.3 (adudir.com)",
           "totals": {"files": len(rows), "bytes": total},
           "files": rows}
    json.dump(man, open(os.path.join(PKG, "MANIFEST.json"), "w", encoding="utf-8"),
              ensure_ascii=False, indent=1)
    return len(rows), total


README = """# ADu Director 1.5.3 · 逆向归档

对象：ADu Director 1.5.3（Electron + Python + ESM 渲染引擎）
发行方：adudir.com
归档日期：{date}

## 里面有什么

```
reports/
  01-底层逻辑拆解.md     第一轮：读源码得出的架构与四条原理
  02-REA第二轮.md        REA 6.10.1 静态重建：IPC 边界、签名链、曝光审计
  03-全量总报告.md       五层架构总览 + 证据索引
  04-底裤版.md           规模总账、领域模型字典、工具面、提示词真源、模板目录
  05-全量清单.md         577 模块 + 164 ESM + 303 路由 + 1125 类的逐条索引

source/                  原样留档的全部代码与契约（{nfiles} 个文件）
  backend/               577 个 Python 模块
  motion-studio/         渲染引擎 165 个 ESM + 服务端/桌面端
  deep-agent/            agent 系统提示词与插件
  contracts/             JSON Schema 全套
  _asar/                 从 app.asar 解出的主进程/渲染进程 bundle
  MANIFEST.json          逐文件 SHA-256（在 source/ 同级另有一份）

evidence/
  atlas.json             机器可读符号图谱（模块/类/函数签名/路由/ESM 导出）
  backend_map.json       后端模块依赖与规模
  exposure2.json         REA 发布曝光审计原始结果
  capture.json           REA 动态注入的失败取证

tools/                   本次用到的自建脚本（asar 解析 / 建图 / 归档 / 校验）
MANIFEST.json            包内逐文件 SHA-256
SHA256SUMS.txt           压缩包本身的校验值

## 快速校验

```bash
# 单文件
python -c "import json,hashlib;m=json.load(open('MANIFEST.json',encoding='utf-8'));r=[x for x in m['files'] if x['path'].endswith('seedance_lint.py')][0];print(r['sha256']==hashlib.sha256(open(r['path'],'rb').read()).hexdigest())"

# 整包
sha256sum -c SHA256SUMS.txt        # Linux/macOS
Get-FileHash ADu-Reverse-1.5.3.zip # Windows
```

## 怎么查东西

```bash
# 某个模块干什么
grep -n "popcut/seedance_lint" reports/05-全量清单.md

# 所有路由
sed -n '/## 1. 后端路由总表/,/## 2./p' reports/05-全量清单.md

# 图谱里查任何导出
python -c "import json;a=json.load(open('evidence/atlas.json',encoding='utf-8'));print([e['exports'] for e in a['engine'] if 'timeline' in e['path']])"
```

## 没拿到的四样

| 项 | 原因 |
|---|---|
| `assistant-skills.pack` 内容 | `ASB1` 二进制封存；7 个技能的名字/版本/sha256 在 `source/_asar/dist-electron/assistant-skills.summary.json` |
| 运行时真实注册 | Electron `EnableNodeCliInspectArguments` fuse 关闭，动态注入失败（见 `evidence/capture.json`） |
| 服务端 / 计费后端 | 不在本机，仅确认 `pricing_client` / `billing_client` / `gating_client` 存在 |
| 模板包二进制 | 闭源分发 + 设备绑定 |

大件在 `ADu-Reverse-1.5.3-extras.zip`：原版 `app.asar`（370.8 MB）与 REA 两份完整证据（246 MB）。

## 一句话结论

它值钱的不是模型，是那套笼子：**画面是 t 的纯函数 · 时间是引用 · 写入必过闸门 · 评分当适应度 · 全程留痕**。
"""


def write_readme(nfiles):
    p = os.path.join(PKG, "README.md")
    open(p, "w", encoding="utf-8").write(
        README.format(date=time.strftime("%Y-%m-%d"), nfiles=f"{nfiles:,}"))


def zips():
    os.makedirs(OUT, exist_ok=True)
    main_zip = os.path.join(OUT, f"{NAME}.zip")
    extras_zip = os.path.join(OUT, f"{NAME}-extras.zip")
    for p in (main_zip, extras_zip):
        rm(p)

    with zipfile.ZipFile(main_zip, "w", zipfile.ZIP_DEFLATED, compresslevel=9) as z:
        for dp, dns, fns in os.walk(PKG):
            for fn in fns:
                p = os.path.join(dp, fn)
                arc = os.path.join(NAME, os.path.relpath(p, PKG)).replace("\\", "/")
                z.write(p, arc)
    print("主包:", round(os.path.getsize(main_zip) / 1048576, 1), "MB")

    with zipfile.ZipFile(extras_zip, "w", zipfile.ZIP_DEFLATED, compresslevel=6) as z:
        if os.path.isfile(BIG_ASAR):
            z.write(BIG_ASAR, f"{NAME}/extras/app.asar.original")
        for e in BIG_EVID:
            if os.path.isfile(e):
                z.write(e, f"{NAME}/extras/{os.path.basename(e)}")
    print("大件包:", round(os.path.getsize(extras_zip) / 1048576, 1), "MB")

    lines = []
    for p in (main_zip, extras_zip):
        lines.append(f"{sha256(p)}  {os.path.basename(p)}")
    open(os.path.join(OUT, "SHA256SUMS.txt"), "w", encoding="utf-8").write("\n".join(lines) + "\n")
    return main_zip, extras_zip


if __name__ == "__main__":
    nfiles, total = build_tree()
    write_readme(nfiles)
    # 包内 SHA256SUMS
    rows = []
    for dp, dns, fns in os.walk(PKG):
        for fn in fns:
            p = os.path.join(dp, fn)
            rows.append((os.path.relpath(p, PKG).replace("\\", "/"), sha256(p)))
    rows.sort()
    open(os.path.join(PKG, "SHA256SUMS.txt"), "w", encoding="utf-8").write(
        "\n".join(f"{h}  {p}" for p, h in rows) + "\n")

    mz, ez = zips()
    print(f"\n包内 {nfiles} 文件 / {total/1048576:.1f} MB")
    for p in (mz, ez):
        print(f"  {os.path.basename(p):34s} {os.path.getsize(p)/1048576:8.1f} MB")
    print("\n输出目录:", OUT)