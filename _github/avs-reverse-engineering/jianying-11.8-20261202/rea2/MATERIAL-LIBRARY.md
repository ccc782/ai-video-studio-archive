# 素材库落地实录（官方接口批量下载）

> 时间：2026-11-25 10:44–11:11
> 工具：`kernel\mat_download.py`（走 `lyra material download`）
> 结果：**361 个素材包 / 19,010 个文件 / 305 MB**，落地在 `jianying_rea2\materials\`

---

## 0. 一句话

你原来问“难道我一个个下载吗”——不用。一个脚本、一份清单，**363 个资源 27 分钟全下来**，成功 361 个，剩 2 个是资源池侧的问题（`-100202`）。

---

## 1. 实测结果

```
输入    363 个 resource_id（snowflake，全部来自本地缓存清单）
类型    effect
间隔    1.5 秒/条，串行
耗时    1618 秒（约 27 分钟）
结果    成功 359 / 失败 4 → 重试后成功 +2 → 共 361
落地    jianying_rea2\materials\<resource_id>\<md5>\...
体积    19,010 个文件 / 304.2 MB
```

文件类型分布（**这就是素材包的全部内容**）：

```
.frag 2360   .vert 2327   .meta 2151   .png 2067   .material 1497
.json 1296   .xshader 1230   .mesh 1161   .js 973   .lua 972
```

### 剩下的 2 个

```
7399497600740740392   -100202 material command failed in resource_pool
7442228961163088434   -100202 material command failed in resource_pool
```

`-100202` 是资源池侧返回（资源已下架 / 当前账号无该资源访问权）。换类型重试过，仍是同一错误，属于服务端状态，不是脚本问题。

---

## 2. 下载器（`kernel\mat_download.py`）

```powershell
# 一份清单批量落地
python jianying_rea2\kernel\mat_download.py --ids-file ids.txt --type effect --out-dir D:\materials

# 内联几个
python jianying_rea2\kernel\mat_download.py --ids 7663713231067745598,7702818720111955262 --type effect --out-dir D:\materials

# 类型不确定 → 自动探测（先 query 再 download）
python jianying_rea2\kernel\mat_download.py --ids-file ids.txt --type auto --out-dir D:\materials

# 只跑前 20 条试水
python jianying_rea2\kernel\mat_download.py --ids-file ids.txt --type effect --out-dir D:\materials --limit 20
```

| 参数 | 作用 |
|---|---|
| `--ids-file` / `--ids` | 清单来源（txt 每行一个，或内联逗号分隔）|
| `--type` | `music sticker effect transition text_template sound photo video template filter`，或 `auto` |
| `--out-dir` | 落地根目录 |
| `--delay` | 每条间隔，默认 2.5 秒 |
| `--limit` | 只处理前 N 条 |

**行为**：串行、目标目录已存在该 ID 就跳过（断点续传）、失败只记录不中断、每条写 `_download_log.jsonl`（含 `err_code` / `path` / `md5`）。

---

## 3. 一个素材包长什么样（实测，完整可执行）

```
materials\<resource_id>\<md5>\
├─ config.json                 挂载 + composer_param（界面滑杆：key/default/min/max）
├─ algorithmConfig.json        算法节点图（blit/face/…）+ 模型引用（tt_face_extra 等）
├─ extra.json  effect_required_files.tag
└─ AmazingFeature\
   ├─ main.scene               场景图（节点连线的总和）
   ├─ sticker.config  scene.config
   ├─ content.json  js-meta.json  lua-meta.json
   ├─ LuaRTTI.MarkGen.lua      Lua 逻辑
   ├─ lua\AudioProxyManager.lua  lua\forTrans.lua
   ├─ xshader\noface.xshader   ← 着色器
   ├─ material\noface.material ← 材质
   ├─ mesh\Quad.mesh           ← 网格
   ├─ rt\outputTex.rt          ← 渲染目标
   ├─ audio\<id>.mp3           ← 自带音效（部分素材有）
   └─ Library\ShaderData\...   ← shader 数据表
```

另一个 ID 落地成 `AmazingAuto_out\` 结构（模板类）。

**结论**：一个素材包 = shader + material + mesh + render target + scene 图 + lua 脚本 + 参数声明 + 贴图 + 音效。**拿到包就能在自己的引擎里复现**，前提是渲染器支持它的 `.xshader` / `.material` 格式（该格式已在 `render\ASSET-FORMAT.md` 里解析为 `%SerializedFormat%@` 容器）。

---

## 4. 怎么往库里加新素材

这套 363 个来自"本地已有 ID 的回填"。要扩新素材，走两步：

```powershell
$shim='C:\AI Video Studio工程参考\jianying_rea\work_cli\host-lyra.cmd'

# ① 发现：拿 ID（话题目录 → 话题内列表，带分页）
& $shim material topic --type sticker --resource-platform vimo --limit 200 > topics.json
& $shim material topic --type sticker --id 10515 --limit 50 > items1.json     # 翻到 has_more=false
& $shim material search --type effect --prompt "光效 粒子" --limit 30 --filter-commercial > s.json

# ② 抽 resource_id（jq / python 一行）
python -c "import json;d=json.load(open('items1.json',encoding='utf-8-sig'));print('\n'.join(i['resource_id'] for i in d['result']['items']))" > ids.txt

# ③ 落地
python jianying_rea2\kernel\mat_download.py --ids-file ids.txt --type sticker --out-dir D:\materials
```

发现走 `topic` / `search` 的分页，下载一条一个。**不做并发轰炸，不碰签名 URL**（`x-expires` + `x-signature` 由服务端签发，本身就让批量行为可追踪）。

---

## 5. 目录现状

```
jianying_rea2\materials\        361 个素材包 / 19,010 文件 / 304 MB   ← 本次落地
jianying_rea2\materials-test\   3 个（测试用，可删）
User Data\Cache\effect\         625 个包 / 26,570 文件 / 743 MB      ← 剪映自己下载的
```

两批合起来，本机可用素材包约 **986 个**（有重复 ID）。

---

## 6. 复现

```powershell
# 从本地缓存 ID 重建清单
python jianying_rea2\kernel\id_forms.py        # 生成 ids-snowflake.txt
# 全量落地
python jianying_rea2\kernel\mat_download.py --ids-file jianying_rea2\kernel\_scratch\ids-snowflake.txt --type effect --out-dir jianying_rea2\materials --delay 1.5
```