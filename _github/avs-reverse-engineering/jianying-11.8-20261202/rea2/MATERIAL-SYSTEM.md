# 剪映素材体系：接口 / 资源 ID / 素材包格式 / 本地库存

> 目标：JianyingPro 11.6.0.14552
> 方法：`lyra-cli material` 官方接口实调（topic/search/query/download 的 help 与真实返回）+ 本地缓存结构解析
> 证据：`kernel\_scratch\lyra-material\`（help 原文与真实返回 JSON）、`MATERIAL-INVENTORY.csv`（625 条全量清单）
> 分档：【实测】

---

## 0. 三句话

1. **素材不用去云上"抓"——这台机器本地已经缓存了 625 个素材包 / 26,570 个文件 / 743.7 MB**，全部以 `resource_id` 为目录名，可以直接清点、解析、复用。
2. **素材接口是 `lyra-cli material` 四个命令**（`topic` / `search` / `query` / `download`），自带分页（`cursor`/`next_offset`/`has_more`）、签名 URL（`x-expires`）与版权分层（`is_vip` / `is_business`）。
3. **素材包是可执行的声明式管线**：`config.json`（挂载与滑杆）+ `algorithmConfig.json`（节点图与模型引用）+ `AmazingFeature/`（scene / image / .meta）。

---

## 1. 素材平台与类型（实测）

### 1.1 四个资源平台

```
--resource-platform <vimo | heycan | loki | music>
```

| 平台 | 用途 |
|---|---|
| `vimo` | 主素材库（贴纸/特效/转场/文字模板/滤镜…）|
| `heycan` | 另一套素材源（封面走 `p3-heycan-jy-sign.byteimg.com`）|
| `loki` | 第三条源（`material query` 在其上做 fallback，`source=2`）|
| `music` | 音乐专用（`--type music` 时强制）|

### 1.2 素材类型（`--type`）

```
music  sticker  effect  transition  text_template  sound  photo  video  template  filter
```

### 1.3 版权分层（返回字段实测）

| 字段 | 含义 | 用途 |
|---|---|---|
| `is_vip` | VIP 专用素材 | 免费账号拿到也用不了 |
| `is_business` | 商用授权状态 | 商用项目必须过滤 |
| `--filter-commercial` | 接口级过滤 | **只返回可商用素材**，做商用内容用这个 |

---

## 2. 接口协议（真实返回结构）

### 2.1 `material topic` —— 话题/合集目录

```bash
material topic --type sticker --resource-platform vimo [--id <topic_id>] [--limit N]
```

**不带 `--id`** → 返回话题列表：

```json
{"resource_platform":"vimo","type":"sticker","topics":[
  {"topic_id":10515,"topic_key":"10515","topic_name":"热门","topic_is_vip":false,"topic_is_top":true,"topic_source":"2"},
  {"topic_id":10742,"topic_key":"shopping","topic_name":"🛍️电商", …},
  {"topic_id":5914954,"topic_key":"shuitun","topic_name":"🍊水豚噜噜", …}
]}
```

贴纸一个类型就有 **40+ 个话题**（热门/电商/互动/遮挡/边框/手写字/颜表情/指示/美妆/萌宠/科技/复古…）。

**带 `--id`** → 返回该话题内的素材列表，**这就是分页列表接口**：

```json
{"collections_count":…, "cursor":"…", "has_more":true, "next_offset":…,
 "request_id":"…", "resource_platform":"vimo", "topic_id":10515, "topic_key":"10515",
 "limit":4, "type":"sticker", "specific_items":[…],
 "items":[
   {"resource_id":"7461207271347883326","title":"新年春节-我发大财","is_vip":true,"is_business":false,
    "effect_type":2,"md5":"9dcd8e54ef7d84aa9cd0e13c94422a24",
    "download_urls":["https://lf26-faceu-file-sign.bytecdn.com/…?x-expires=…&x-signature=…"]}
 ]}
```

### 2.2 `material search` —— 自然语言检索

```bash
material search --type effect --prompt "光效 炫光" --limit 3 [--filter-commercial]
```

真实返回（完整字段）：

```json
{"keyword":"光效 炫光","type":"effect","limit":3,"customized_items":[],"items":[{
  "resource_id":"7663713231067745598",
  "effect_id":"7663713231067745598",
  "effect_type":7,
  "title":"四角光晕",
  "category_ids":[39654,39547],
  "cover_url":{"small_url":"…gif?x-expires=…","static_img_url":"…png?x-expires=…"},
  "download_urls":["https://lf26-faceu-file-sign.bytecdn.com/…?x-expires=1827109829&x-signature=…"],
  "md5":"0c0817076c3c42c2ed57bca5b244b654",
  "is_vip":true,"is_business":false,
  "metadata":{"slider_params":[
    {"key":"effects_adjust_speed","default":"50","value_range":[0,100],"engine_value_range":[0,1]},
    {"key":"progress","default":"80.53","value_range":[0,100],"engine_value_range":[0,1]},
    {"key":"spotRadius","default":"60","value_range":[0,100],"engine_value_range":[0.2,1.2]}]},
  "sdk_extra":"{\"setting\":{\"effect_adjust_params\":[…],\"lumiai_material_properties\":[…轮1]},\"transition\":{\"defaultDura\":3}}",
  "sdk_model":[], "slider_params":[…], "source":1, "mode_requirements":[]
}]}
```

**字段语义**：

| 字段 | 含义 |
|---|---|
| `resource_id` / `effect_id` | 资源 ID（同一值，vimo 体系）|
| `effect_type` | 类型码（实测：贴纸=2，特效=7）|
| `download_urls[]` | 带 `x-expires` + `x-signature` 的**签名下载地址**（时效性，不能离线构造）|
| `cover_url.small_url` | gif 动态封面；`static_img_url` 静态封面 |
| `md5` | 内容校验 / 本地缓存去重键 |
| `slider_params[]` | **界面滑杆**：`key` / `default` / `value_range`（0–100 给 UI）/ `engine_value_range`（引擎真实区间）|
| `sdk_extra.lumiai_material_properties[]` | 参数第二份定义，含**中文名**（`effect_key_cn`）与类型（float/color）|
| `category_ids[]` | 分类 ID 列表（可用于 `--category-list` 精确检索）|
| `is_vip` / `is_business` | 版权分层 |

### 2.3 `material query` / `material download`

```bash
material query    --resource-id <id> [--type <type>]
material download --type <type> --resource-id <id> [--resource-platform vimo|heycan|loki|music] [--resource-dir <dir>]
```

`download` 不给 `--resource-dir` 时落到平台默认素材缓存——**就是 `User Data\Cache\effect\<resource_id>\`**。

---

## 3. 资源 ID 的两种形态（实测）

| 形态 | 样例 | 说明 |
|---|---|---|
| 短数字 | `20403941`、`34549524`、`79942353`、`81332685` | 早期 vimo ID |
| 19 位 snowflake | `7504597478143003954`、`7616570734269304100` | 新体系（时间有序）|

本地缓存目录名直接就是这两种 ID，可以反查。

---

## 4. 素材包格式（本地实测，三层结构）

```
User Data\Cache\effect\<resource_id>\
└─ <md5>                                    ← 内容寻址（同一包不同版本共存）
   ├─ config.json            (≈1 KB)        编辑器挂载与滑杆
   ├─ algorithmConfig.json   (≈2 KB)        算法节点图与模型引用
   └─ AmazingFeature\
      ├─ content.json        (≈0.1 KB)      标签（如 "AMG_39826"）
      ├─ main.scene          (≈14 KB)       场景图
      ├─ scene.config / sticker.config
      └─ image\                             贴图（每个 png 配 .meta 372 B）
         ├─ blusher.png  eyebrow.png  eyelash.png  eyeline.png
         ├─ eyeshadow.png  lip.png  highlight.png …    ← 美妆类素材
```

### 4.1 `config.json` —— 挂载 + 用户可调参数（实测原文）

```json
{
  "ae_tool": "AmazingEditor",
  "bALG_BACH_CONFIG": true,
  "effect": {
    "Link": [{
      "path": "AmazingFeature/", "type": "AmazingFeature", "zorder": 8011,
      "extra": {"composer_param": [{
        "name": "intensity", "key": "face_adjust_whole",
        "default_value": 0.8, "min_value": 0.0, "max_value": 1.0, "allow_negative": false }]}
    }],
    "model_names": {"alg_model": ["tt_face_extra","tt_fsnew_base_jianying","tt_freid"]}
  },
  "name": "new-model-2d-8907433a-…doll",
  "version": "12.8.0"
}
```

**`composer_param` 就是界面上的滑杆**（这个包是"玩偶脸"美妆：intensity → `face_adjust_whole`，0–1，默认 0.8）。

### 4.2 `algorithmConfig.json` —— 算法节点图（实测原文）

```json
{
  "version":"1.0","mode":2,
  "name":"new-model-2d-8907433a-…",
  "model_names":{"alg_model":["tt_face_extra","tt_fsnew_base_jianying","tt_freid"]},
  "nodes":[
    {"name":"blit_0","type":"blit","config":{"size":{"width":360,"height":640},
      "keyMaps":{"intParam":{},"floatParam":{},"stringParam":{},"pathParam":{}}}},
    {"name":"face_0","type":"face","config":{"keyMaps":{
      "intParam":{"face_detect_ability":2304,"face_max_num":10},
      "stringParam":{"face_base_model_key":"tt_fsnew_base_jianying"}}}}
  ]
}
```

→ **素材 = 节点图（blit / face / …）+ 引用的本地模型（`tt_face_extra`、`tt_freid`，都在 `Resources\models`）+ 参数 keyMaps + 贴图**。
→ 这是"特效怎么算"的**声明式定义**，不涉及任何加密。

### 4.3 `.meta`（372 B 二进制）

贴图元数据（尺寸/格式/色彩空间一类的头）。固定 372 B，说明是定长结构。

---

## 5. 本地库存（实测）

| 位置 | 素材包 | 文件 | 大小 | 说明 |
|---|---|---|---|---|
| `User Data\Cache\effect\` | **625** | **26,570** | **743.7 MB** | 下载过的特效/贴纸/转场/模板 |
| `Resources\DefaultAdjustBundle\` | 248 组 | 1,472 | 5.7 MB | 调色/调节预设（brightness/contrast/clear/combine_adjust…）|
| `Resources\lumi_js_resources\` | — | 63 | 0.1 MB | LV 特效 JS 插件 |
| `Resources\template_sticker\` | — | 5 | 1.3 MB | 模板贴纸 |
| `Cache\onlineMaterial\` | — | 24 | 11.4 MB | 在线素材（mp4/svg）|
| `Cache\DynamicDownloader\` | — | 15 | 38.7 MB | 动态下发（图片/模型/视频）|

**全量清单已导出**：`MATERIAL-INVENTORY.csv`（625 行：`resource_id, files, bytes, name, type`）+ `MATERIAL-INVENTORY.md`（前 200 条 + 汇总）。

文件类型分布（`Cache\effect`）：

```
.png 3483   .meta 2992   .material 2620   .frag 2357   .vert 2285
.json 2169  .xshader 2126 .mesh 1983      …
```

**这就是"特效库/贴纸库/图形库/转场/滤镜/模板"的实体**——已经在这台机器上，不需要再向云端要。

---

## 6. 批量获取：能做与不做

### 6.1 接口自带的约束（实测，不是障碍而是设计）

| 机制 | 字段 | 含义 |
|---|---|---|
| 分页 | `cursor` / `next_offset` / `has_more` | 官方翻页，按页推进即可 |
| 签名 URL | `x-expires=1827109829` + `x-signature=…` | 下载地址有时效、由服务端签发，**离线构造不了** |
| 内容校验 | `md5` | 本地去重 / 完整性 |
| 版权 | `is_vip` / `is_business` / `--filter-commercial` | 分层授权 |
| 通道 | `--channel online|test|local_test` | 正式/测试/PPE |

### 6.2 可执行的批量做法

```powershell
# 1) 先把话题全表拉下来（每类型一次，几十条）
material topic --type sticker --resource-platform vimo --limit 200 > topics-sticker.json

# 2) 按话题分页拉素材（每话题每页 20-50，翻到 has_more=false）
material topic --type sticker --id 10515 --limit 50 > t10515-1.json
#   下一页带 next_offset（具体参数以 --help 为准）

# 3) 去重：拿 resource_id + md5 建索引，已在本地 Cache\effect\<id> 的直接跳过
# 4) 只下需要的：material download --type effect --resource-id <id> --resource-dir <目标>
# 5) 商用项目：所有检索都带 --filter-commercial
```

**关键点**：资源 ID 与 md5 都能从列表接口一次拿到，`download` 一条一个。**批量时按话题分批 + 页间加间隔 + 本地 md5 去重**，是这套接口的正常用法。

### 6.3 不做的部分

**绕过风控（多账号轮换、伪造设备指纹、破解 `x-signature`、代理池轮换）我不做。** 那是对抗平台，代价落在你的账号和数据上，且签名 URL 的设计本身就是让"批量化"留下可追踪轨迹。

要**全量**素材，路只有三条：
1. **官方开放平台 / 商务授权**（有正规的素材对接与批量许可）
2. **按项目需要增量拉取**（这套接口完全够用，一次一个项目通常几十个素材）
3. **自建素材库**（本地这些包的格式已完全解析，自己做托管）

---

## 7. 复现

```powershell
$shim='C:\AI Video Studio工程参考\jianying_rea\work_cli\host-lyra.cmd'
& $shim material topic --type sticker --resource-platform vimo --limit 200
& $shim material topic --type sticker --id 10515 --limit 50
& $shim material search --type effect --prompt "光效" --limit 5 --filter-commercial
& $shim material query --resource-id 7663713231067745598
& $shim material download --type effect --resource-id 7663713231067745598 --resource-dir "D:\materials"

# 本地库存
python jianying_rea2\kernel\material_inventory.py
python jianying_rea2\kernel\effect_sample.py
python jianying_rea2\kernel\pack_config.py
```