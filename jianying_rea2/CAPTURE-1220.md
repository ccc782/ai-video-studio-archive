# 运行时抓取实录（2026-12-02 14:21–14:34，剪映 11.8.0.14778）

> 方法：`kernel\monitor.py` 每 1.5 秒一轮，记录窗口类名 / 进程模块 / `User Data` 文件变化 / 本地端口
> 原始日志：`monitor.jsonl`（372 条）
> 分档：【实测】

---

## 0. 抓到的规模

```
时长     14:21:15 → 14:34:51（13 分 36 秒）
记录     372 条
文件变更 1,000+ 次，覆盖 28 个目录
主进程   1959 MB → 2415 MB，模块 335 → 341 → 338
新进程   JianyingPro#7068（--type=renderer，CEF 面板）
```

---

## 1. 操作时间线（按文件落盘顺序反推）

| 时间 | 落盘证据 | 操作 |
|---|---|---|
| 14:21:05 | 新建 `Projects\com.lveditor.draft\12月2日\`：`.locked`、`draft_settings`、`agent_adoption_ledger.db` 112 KB | **新建工程** |
| 14:21:06-07 | `timeline_layout.json`、`key_value.json` | 时间线布局初始化 |
| 14:21:17 | `draft_virtual_store.json` | 虚拟存储建立 |
| 14:21:25 | 主进程模块 +6 | 功能面板模块加载 |
| 14:21:48 | `draft_biz_config.json` | 轨道/面板配置变更 |
| 14:23:49 | 新进程 `#7068 --type=renderer` | 打开 CEF 面板 |
| 14:23:53 | `draft.extra` 开始增长（最终 **296.5 KB**）| 扩展数据写入 |
| **14:24:49** | `Cache\recognize\4bd43c24….m4a` **55.9 MB** + `.pcm` **414.5 MB** | **音频送 ASR**（抽取→转未压缩 PCM）|
| **14:26:15** | `crypto_key_store.dat` 出现在**草稿目录** | 草稿级密钥生成 |
| 14:26:25-34 | `draft_content.json` 3.7 KB → **4273 KB**，`template-2.tmp` | **草稿保存**（内容量跳了 1000 倍）|
| **14:28:01** | 第二个 `7c9c0ea1….m4a` | 第二次识别启动 |
| 14:28+ | `Resources\asr\9585036271….json` **1.36 MB** | **ASR 结果落盘** |
| 14:30+ | `Resources\combination\95DB9B4A….aac` **26.98 MB** | **复合片段**生成并抽音频 |
| 14:31+ | `subdraft\EC043DF1…\draft_content.json` **2.08 MB** | **子草稿**生成 |
| 14:32+ | `Cache\frameThumbnail\f3563a05…\68x38\` 42 张 | 时间线缩略图 |
| 全程 | `Tracking\tracking_v2.db-wal` 267 次 | 埋点（最勤）|

---

## 2. 抓到的产物（按类别）

### 2.1 草稿
```
draft_content.json            4273.1 KB   密文（头 'AGF6N7Ii29A1/cwr'，标准 base64）
draft_content.json.bak        4273.1 KB
template-2.tmp                4273.1 KB
draft.extra                    296.5 KB   ← 比新建时(0)暴涨
draft_meta_info.json             4.0 KB
draft_cover.jpg                151.6 KB
```

### 2.2 ASR（语音识别）
```
Resources\asr\9585036271….json        1356.3 KB   **密文**（头 ed b4 fa f7…，UTF-8/16/GBK 全部解不开）
Cache\recognize\4bd43c24….m4a           55915 KB   抽取的音频
Cache\recognize\4bd43c24….m4a.pcm      414464 KB   未压缩 PCM（识别输入）
```
文件名带时间戳 `0_2405966666` = **0 → 2405.97 秒**（约 40 分钟总长）。

### 2.3 复合片段
```
Resources\combination\95DB9B4A-118E-4bea-A7C6-9FC0696E49D1_audio.aac   26982.7 KB
subdraft\EC043DF1-DBC3-4705-8ABD-E5881AE9D98F\draft_content.json        2082.2 KB  **明文 JSON**
subdraft\EC043DF1-…\sub_draft_config.json                                  0.5 KB
subdraft\EC043DF1-…\draft_cover.jpg                                       13.3 KB
```

### 2.4 附件与缓存
```
Timelines\83FD1AA8-…\common_attachment\attachment_script_video.json   1458.7 KB
Timelines\83FD1AA8-…\common_attachment\attachment_action_scene.json    699.7 KB
common_attachment\attachment_id_mapping.json                            64.7 KB
Cache\ressdk_db\1678400249665445628\rp.db                              50 MB + wal
Cache\frameThumbnail\<2 个 hash>\82x46 38 张 / 68x38 42 张
Cache\ILASDKDB\scan.db, Cache\tts, Cache\tryInputText, Cache\TextEditorExport
Config\gpuSupport.ini（5 次）
```

---

## 3. 四条新发现（相对 11.6）

### ① 11.8 不再生成 `draft_info.json`

草稿目录里**没有明文全量草稿**了。11.6 那份 4 MB 的 `draft_info.json` 走的路子在新版断了。
**替代读法**：`Timelines\<id>\draft_content.json`（密文，需引擎解密）+ `subdraft\*\draft_content.json`（**明文**）+ `lyra extract`。

### ② 主草稿密文头变了：`AGF6N7Ii29A1/cwr`

不再是 `Abc…`。这正好印证之前那条结论——**`Abc` 不是魔数，只是标准 base64 的开头三字符**，换一份草稿开头就变成 `AGF`。
流密码、长度保持、无 IV 头这些特征保持。

### ③ ASR 中间结果也加密了

`Resources\asr\*.json` 1.36 MB，头 `ed b4 fa f7 f8 f1 e3 f7…`，UTF-8 / UTF-16LE / UTF-16BE / GBK **全部解不开**。
→ 11.6 时这类中间结果还能直接读，11.8 加了保护。

### ④ 子草稿仍是明文，且字段比主草稿多

`subdraft\EC043DF1…\draft_content.json` **2.08 MB 明文**，36 个顶层键：

```
canvas_config color_space config cover create_time draft_type duration extra_info fps
free_render_index_mode_on function_assistant_info group_container id is_drop_frame_timecode
keyframe_graph_list keyframes last_modified_platform lyrics_effects materials
mixed_track_mode_on mutable_config name new_version path platform relationships
render_index_track_mode_on retouch_cover smart_ads_info source static_cover_image_path
time_marks tracks uneven_animation_template_info update_time version
```

**11.8 新增的键**（11.6 没有）：
```
function_assistant_info     功能助手状态
lyrics_effects              歌词特效
mixed_track_mode_on         混合轨道模式
smart_ads_info              智能广告信息（商用）
uneven_animation_template_info  非均匀动画模板
```

内容实测：`duration: 0`、`canvas 0×0`、`tracks: [('video', 1)]`、`materials` 非空 8 表（canvases / drafts / material_colors / placeholder_infos / sound_channel_mappings / speeds / videos / vocal_separations 各 1）。

`sub_draft_config.json`：
```json
{"audio_path":"","cover_height":180,"cover_path":"draft_cover.jpg","cover_width":320,
 "draft_json_file":"draft_content.json","id":"EC043DF1-…",
 "import_time_ms":1796193137205,"is_from_multi_timeline":false,"is_from_sub_draft":true, …}
```

注意：**目录 id `EC043DF1` ≠ 内部 draft id `3EE69441`**，两者不同源。

---

## 4. 可复用的抓取套路

```powershell
# 实时抓（1.5 秒一轮，写 jsonl）
python jianying_rea2\kernel\monitor.py --seconds 1800 --interval 1.5

# 事后分析（界面切换 / 模块增减 / 目录聚合 / 高频文件）
python jianying_rea2\kernel\monitor_report.py
python jianying_rea2\kernel\mon_analyze.py

# 针对某次操作的产物深挖
python jianying_rea2\kernel\capture_inspect.py
```

**判断操作类型的指纹**（从这次实测归纳）：

| 操作 | 落盘指纹 |
|---|---|
| 新建工程 | `.locked` + `draft_settings` + `agent_adoption_ledger.db` |
| 送 ASR | `Cache\recognize\*.m4a` + `*.pcm`（PCM 一般比 m4a 大 7–8 倍）|
| ASR 完成 | `Resources\asr\*.json`（密文）|
| 复合片段 | `Resources\combination\*_audio.aac` + `subdraft\<id>\` |
| 时间线缩略图 | `Cache\frameThumbnail\<hash>\<WxH>\` 批量 PNG |
| 素材面板/资源加载 | `Cache\ressdk_db\rp.db` 增长 + `Cache\image\*` |
| GPU 渲染活动 | `Cache\program\3\VE-glQueue` / `VE-glAlgorithmQueue` |
| 保存 | `draft_content.json` + `.bak` + `template-2.tmp` 三件套同时改 |