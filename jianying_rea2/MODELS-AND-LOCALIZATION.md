# 剪映本地模型全账 + 纯本地化转换方案

> 目标：JianyingPro 11.6.0.14552，采样 2026-11-24
> 扫描范围：`Apps\11.6.0.14552\` + `User Data\`，模型类扩展名 `.model/.bytenn/.nnet/.onnx/.dat/.cbin`
> 结果：**191 个权重文件 / 1,403.8 MB**（含三份重复的 CLIP 182 MB）
> 证据文件：`kernel\_scratch\model-files.txt`、`model-tree.txt`、`model-headers.txt`、`ort-providers.txt`、`bytenn-runtime.txt`

---

## 0. 三句话

1. **两套模型格式并存**：标准 **ONNX**（ASR/CLIP，可任何人直接跑）与字节自研 **byteNN**（`.model/.bytenn/.nnet/.dat`，占绝大多数，只能用它自己的 runtime 或逆向容器）。
2. **两套推理后端**：`onnxruntime.dll`（CUDA / TensorRT / OpenVINO / QNN / DML / CPU 六个 provider 全在）+ `bytenn_dsp.dll`（DSP/HVX）+ `bytenn_openvinowrapper.dll`（NPU）+ `QnnHtp.dll`（高通 Hexagon NPU）。
3. **模型不是随版本全量下发**：191 个文件的时间戳横跨 2025-03 到 2026-11，按 md5 命名缓存、跨版本复用。ASR 那 426 MB 是 2026-03-11 下的，8 个月没重下。

---

## 1. 模型时间线（按 mtime 分月统计，实测）

| 月份 | 文件数 | 大小 | 是什么 |
|---|---|---|---|
| 2025-03 | 1 | 0.0 MB | 遗留空壳 |
| **2026-03-11** | 4 | **426.8 MB** | **本地 ASR 全套**（encoder/decoder/punc/classifier + cur-model 694 MB 另算）|
| 2026-07-11/12 | 48 | 157.4 MB | 按需下载的算法模型（`Cache\effect\model`，md5 命名）|
| **2026-10-14/15** | 127 | **829.7 MB** | **随安装包下发**（本版本主模型集）|
| 2026-11-01/04 | 15 | 6.5 MB | **本周仍在下载**（avatar3dsticker、首页/面板 webp）|

单点证据：

```
asr-model-encoder.onnx        154.61 MB   2026-03-11 14:20
asr-model-decoder.onnx         90.32 MB   2026-03-11 14:20
asr-punc.onnx                 171.76 MB   2026-03-11 14:20
asr-cur-model/model           694.69 MB   2026-03-11 14:20   ← 自研格式，无扩展名
tt_avatar3dsticker_v4.0…model   6.46 MB   2026-11-04            ← 最新
nodehub_clip_d128_30M_…model   26.97 MB   2026-07-12
Resources\models\**（127 个）             2026-10-15 16:41
```

→ 机制：**安装包带一批 + 运行时按需下载 + md5 缓存去重**。`Cache\effect\model` 里文件名带 `_md5<32hex>` 后缀，就是缓存键。

---

## 2. 两种容器格式（魔数级证据）

### 2.1 标准 ONNX（可直接迁移）

```
User Data\SupplysStore\local-asr-supplies\948AFCDD-…\
  asr-model-encoder.onnx     154.61 MB
  asr-model-decoder.onnx      90.32 MB
  asr-punc.onnx              171.76 MB
  asr-model-classifier.onnx   10.07 MB
  asr-punc-token.txt           2.19 MB
  asr-itn-fst.fst              0.51 MB     ← 逆文本归一化 FST
  asr-cur-model/model        694.69 MB     ← 这一份是自研格式
Resources\canvas_agent\models\chinese-clip-vit-base-patch16\onnx\model_quantized.onnx  182 MB
```

ASR 这套是**完整可离线的**：encoder/decoder/punc 三个 ONNX + token 表 + ITN FST + `meta.json`（模型元信息）。用 `onnxruntime` 直接加载即可，不需要剪映。

### 2.2 byteNN 自研容器（占绝大多数）

头部实测（`model-headers.txt`）：

| 文件 | 头 48 字节 | 判读 |
|---|---|---|
| `nn_denoise.bytenn` | `42 4d 00 04 6e dd 03 00 07 00 00 00 …` | **`BM` 魔数** + 版本/段表（`00 04`）+ 偏移表 |
| `tt_matting_video_v1.0.model` | `16 17 1d 18 12 1d 1f 01 60 1b e3 e8 ee e3 e1 ff 42 3d 5a 00 … "tt_matting_gpu_video_v1."` | 16 字节**混淆标识** + 明文 name/version 段 |
| `tt_facebeautify_v2.0.model` | `11 07 13 01 13 16 1f 12 65 2b ed ff ed ea e1 ee 60 bc 08 00 … "v2.0" "facebeautify"` | 同上 |
| `lens_vfi_v1.0.model` | `cf c1 a0 00 03 00 00 00 00…` + `"vfi_"` | 段偏移表 + 明文字符串 |
| `bingo_objectTracking_v1.0.dat` | `"bingo_objectTracking_raw"` + `01 00 00 00` + 维度 | **纯明文自研** |

→ byteNN 容器的共性：**混淆前缀 + 明文 name/version/段表 + 权重块**。结构可解（段表在头），但张量布局要逐层推。

### 2.3 还有第三种：`.metallib`（macOS Metal 版）

```
Resources\models\deflicker\deflicker.bundle\deflicker.metallib   0.08 MB
Resources\models\umvfi\umvfi.bundle\umvfi.metallib               0.09 MB
```

去闪与补帧在 macOS 上是 **Metal 计算着色器**而不是模型权重——同一能力两套实现（Win=byteNN，mac=Metal）。

---

## 3. 推理后端矩阵（实测）

```
onnxruntime.dll                    12.03 MB
  CUDAExecutionProvider       ✓ (1 处符号)
  TensorrtExecutionProvider   ✓
  DmlExecutionProvider        ✓   (DirectML)
  OpenVINOExecutionProvider   ✓
  QNNExecutionProvider        ✓
  CoreMLExecutionProvider     ✓   (mac 用)
  CPUExecutionProvider        ✓
onnxruntime_providers_cuda.dll    695.47 MB   ← 含 cuDNN/cuBLAS，体积即证据
openvino.dll                       13.64 MB
openvino_intel_npu_plugin.dll       2.70 MB
QnnHtp.dll / QnnSystem.dll          4.39 / 4.63 MB   ← 骁龙 Hexagon NPU
bytenn_dsp.dll                      0.25 MB   （bytenn×24, DSP×21, HVX×4, ByteNN×2）
bytenn_openvinowrapper.dll          0.13 MB   （bytenn×2, NPU×6）
nuro.dll                            0.91 MB   （含 converter×1）
```

→ 选路策略：**Win+N 卡用 CUDA，Intel 用 OpenVINO/NPU，ARM 用 QNN/HTP，通用 fallback CPU**；byteNN 走 DSP/HVX 或包装到 OpenVINO。

---

## 4. 模型 → 界面功能 全映射（按目录名 + 文件名，实测）

### 4.1 视觉/人像

| 界面功能 | 模型文件 | 大小 |
|---|---|---|
| 美颜（一键/滑杆）| `facebeautifymodel/tt_facebeautify_v2.0.model` + `facefitting/tt_facefitting1256_v2.0` / `1220_v2.0` + `tt_facefitting_3d/tt_facefitting_3d_v6.1` | 0.55+0.63+0.52+2.00 MB |
| 美颜（GAN 皮肤）| `bingo_facegan_model/female_gan_v3.0.model`、`skin_seg/tt_skin_seg_v5.0` / `_video_seg_fp16_v1.0`、`models/skinunified_v1.0_size1.bytenn` | 5.10+0.25+0.39+1.86 MB |
| 美体（塑形）| `humanparsingmodel/tt_human_parsing_for_jianying_v1.0` + `skeleton_model/tt_skeleton_v7.0` | 0.73+0.38 MB |
| 眼神修正 | `idream/tt_eyegrad_v1.0.model`、`tt_eyefitting/tt_eyefitting_v1.0.model` | 0.93+0.10 MB |
| 头发/头部分割 | `hairparser/tt_hair_v11.0`、`headsegmodel/tt_headseg_v6.0` | 0.08+0.04 MB |
| 手势/手部 | `handmodel/tt_hand_kp_v6.0` / `tt_hand_gesture_v11.0` / `tt_hand_det_v11.0` | 0.33+0.21+0.06 MB |
| 人脸识别/聚类 | `faceverifymodel/tt_faceverify_v7.0`、`faceclustingmodel/douyin_leader_v1.0` / `tt_bigbrother_v6.0`、`freidmodel/tt_freid_v2.0` / `v1.0` / `qingyan_freid_v1.0` | 4.14+3.10+1.59+11.82+5.91+5.91 MB |
| 性别/性别 GAN | `tt_gendergan/tt_gendergan_v4.2.model` | 4.34 MB |
| 漫画风 | `mangamodel/ap_manga_v1.0.model` | 2.92 MB |

### 4.2 抠像 / 分割

| 界面功能 | 模型 |
|---|---|
| 智能抠像（人像）| `tt_salient_human/tt_salient_human_v1.0`(1.39) + `saliency_seg_model/bingo_saliency_seg_v1.0`(3.65) |
| 智能抠像（视频）| `mattingmodel/tt_matting_video_v1.0`(5.64)、`tt_matting_video_gru_v1.0`(3.44)、`saliency_matting_v1.0`(6.74)、`video_saliency_seg_bce_v1.0`(3.79) |
| 自定义/交互抠像（笔刷）| `tt_interactive_matting/tt_interactive_matting_v1.0`(10.53) |
| 对象分割（背景去除等）| `tt_mobilevos/mobilevos_v1.1` / `mobilevos_packed_v1.1`(11.15/11.19) |
| 抠像收边 | `mattingmodel/tt_matting_v15.0` / `tt_matting_big_v15.0`(各 0.20) |
| 主体显著性（素材检索侧）| `nh_nodehub_image/nodehub_image_saliency_v1.0`(0.44)、`nh_script/saliencyseg_crop_script.model` |
| 深度（虚化/景深）| `depthmodel/tt_depth_estimation_v3.0.model`(1.15) |

### 4.3 画面增强

| 界面功能 | 模型 |
|---|---|
| AI 补帧 | `interpolation/lens_vfi_v1.0.model`(10.05)；mac 版 `umvfi.bundle/umvfi.metallib` |
| 视频去闪 | `deflicker.bundle/deflicker.metallib`（mac）；Win 侧走算法库非独立权重 |
| 画面降噪 | `noise_reduction/nn_denoise.bytenn`(0.24) |
| 场景/镜头分割 | `alg_scene_normal/bingo_scene_normal_tt_v2.1`(5.14)、`scene_normal_model/bingo_scene_normal_v2.0`(5.14)、`models/jy_compressShotDetectBackbone_v1.0`(3.90) / `_new`(2.22) / `PredHead`(4.44) |
| 目标追踪 | `object_tracking/bingo_objectTracking_v1.0.dat`(0.16) |
| 智能编码（体积优化）| `v1-models` / `v2-models`：`h264_1080` / `h264_720` / `hevc_1080` / `hevc_720` 的 `smartcodec_v1.nnet`（各 0.2–0.3 MB）|
| 隐形水印（AIGC 溯源）| `invisible_watermark/win_lens_wm_embed_model_c4_v2.bytenn` / `mac_…` + DCT/resize 计算着色器 `.cso` |

### 4.4 音频

| 界面功能 | 模型 |
|---|---|
| 回声消除（录音）| `aec/aec44k_v1.2.model`(0.85) + `aec44k_resnet_echo_cancellation_v1.2`(0.29) |
| 音频事件检测（配乐/氛围）| `audiomodel/aed40_10m.model`(9.33)、`aed_pets_v3.0`(4.76) |
| 句子评分（口播质量）| `audiomodel/sentence_score_v1.0`(6.04) / `v1.1`(4.53) |
| 语音端点/流式 | `audiomodel/bt_streaming_espresso_v1.2`(0.53)、`bt_espresso_mobile_offline_v1.4`(0.38) |
| 音乐→氛围（自动配乐）| `audiomodel/music2vibes/music2vibes_video_mobile_v1.0`(4.84) + `music2vibes_match_mobile_v1.0`(0.68) |
| 本地 ASR | `SupplysStore\local-asr-supplies\…`（ONNX 三件套 + 694 MB 自研 cur-model）|
| 素材语义检索 | `Resources\models\media_search\asr\ptl_{1,2,3}.dat` + `.idx`（向量索引，31 MB）+ CLIP |

### 4.5 数字人 / 3D

| 功能 | 模型 |
|---|---|
| 3D 数字人 | `avatar3d/tt_avatar3d_v4.0.model`(10.04) |
| 数字人驱动 | `avatar_drive/tt_avatar_drive_v1.0.model`(0.60) |
| 3D 贴纸人 | `Cache\effect\model\tt_avatar3dsticker_v4.0…`(6.46，2026-11-04 下载) |

---

## 5. 纯本地化：三档转换方案

### A 档｜直接能跑（标准 ONNX，零逆向）

| 能力 | 资产 | 怎么用 |
|---|---|---|
| 语音识别 | `asr-model-encoder.onnx` + `decoder` + `punc` + `asr-punc-token.txt` + `asr-itn-fst.fst` | `onnxruntime` 直接推理；punc 做标点、FST 做数字/时间归一化 |
| 语义检索/素材理解 | `chinese-clip-vit-base-patch16/onnx/model_quantized.onnx` | 标准 CLIP 视觉塔，配 `ptl_*.dat` 索引结构（自研，需解）|
| 图像处理类 | —— | 用 ffmpeg（包内就是 7.x 全套）+ 自己的管线 |

**注意**：迁移 ASR 只要拷 `SupplysStore\local-asr-supplies\<uuid>\` 整个目录（含 `meta.json`），它自己带模型元信息。

### B 档｜需要 byteNN runtime 或解容器（占绝大多数）

思路三条，按成本排：

1. **直接用它的 runtime 加载**（最省）：`bytenn_dsp.dll` / `bytenn_openvinowrapper.dll` 是加载器；模型头有明文 `name/version/段表`，用 `LoadLibrary` + 解导出可以试通。难点是接口未导出（要逆调用约定）。
2. **解容器**：`BM` 魔数 + 段偏移表 + 明文 name 段，容器层可解；解出权重后要按算子布局重构（`.model` 里张量顺序无文档，需要对照已知网络结构逐层验证）。
3. **换开源等价模型**（**推荐给产品落地**）：

| 剪映能力 | 本地替代 | 说明 |
|---|---|---|
| 智能抠像/人像分割 | RVM / InSPyReNet / BiRefNet | 同一任务，公开权重，ONNX 可跑 |
| 视频对象分割 | SAM2 / MobileSAM | 对应 `mobilevos` / `interactive_matting` |
| 补帧 | RIFE / FILM | 对应 `lens_vfi`，30/50/60fps 三档可复刻 |
| 超分/画质 | Real-ESRGAN / SwinIR | 对应 `upscale-resolution {1080p,2k,4k}` |
| 去闪 | 自研频域滤波 + ffmpeg `deflicker` | 对应 `--mode fluorescent/time-lapse` |
| 美颜 | 磨皮(双边/引导滤波) + 五官形变(landmark) | 对应 `--item skin.whiten/shape.slim_face` |
| 人体解析/美体 | SCHP / PP-HumanSeg | 对应 `humanparsing + skeleton` |
| 人脸识别/聚类 | InsightFace (ArcFace) | 对应 `faceverify / freid` |
| 语音识别 | Whisper / SenseVoice / Paraformer | 对应 ASR 三件套 |
| 回声消除 | WebRTC AEC3 | 对应 `aec44k` |
| 音频事件/配乐氛围 | PANNs / CLAP | 对应 `aed40_10m + music2vibes` |
| 镜头分割 | PySceneDetect / TransNetV2 | 对应 `scene_normal + ShotDetect` |

### C 档｜必须云（本地化不了）

| 能力 | 证据 |
|---|---|
| AIGC 生成（文/图→图/视频）| `media aigc` 明确是异步云任务 |
| 数字人商用 | `Resources\digital_human` 只有 1 个文件，能力在云 |
| MotionGraph / AI 特效 | `draft effect motiongraph` 帮助写 "cloud generation" |
| AI 消除 / AI 扩展 / 智能运镜 / 背景填充 | 只有 `editor-feature-*` 特性 key，无本地权重 |
| 云端 ASR/TTS 音色 | `--speaker` 是 SAMI voice id，服务端合成 |

**判断规则（可复用）**：`Resources\models\` 下有同名目录 → 本地可跑；只有 `editor-feature-*` 字符串、没有权重目录 → 必须云。

---

## 6. 想"完全离线"的最小可行集

按你工作站的用途，离线优先级排序：

1. **解码/编码/封装**：包内 ffmpeg 7 全套（`avcodec/avformat/avfilter/swscale/swresample`），但**没有 libx264/x265** —— H.264/HEVC 只能 NVENC/QSV/AMF/MF，AV1 走 `SvtAv1Enc.dll`。要么接受硬件编码，要么自带 x264/x265。
2. **ASR/字幕**：拷 `local-asr-supplies` 整个目录（426 MB + 694 MB），ONNX 直接跑。
3. **抠像**：优先开源（RVM/BiRefNet），别碰 byteNN。
4. **补帧/超分**：RIFE + Real-ESRGAN，离线全本地。
5. **草稿读写**：用 `Timelines\<id>\draft_content.json` 明文直投（上一轮已实测），不依赖剪映进程。
6. **AI 生成类**：留云端，或接你自己的模型服务。

---

## 7. 未证 / 边界

| 项 | 状态 |
|---|---|
| byteNN 容器完整 schema（段表项、量化参数、张量布局）| 只确认了魔数与明文段，未逐字段解 |
| `bytenn_dsp.dll` / `bytenn_openvinowrapper.dll` 的加载 API | 未逆（无导出名）|
| `asr-cur-model/model`（694 MB，自研格式）是什么 | 未识别（可能是量化后的流式 ASR 主模型）|
| 超分（`upscale-resolution`）的本地权重 | **未找到** —— 可能走云或在 `Cache\effect\model` 动态下载 |
| 智能打光/运镜/扩展/消除的本地权重 | 未找到，判定为云端 |
| `ptl_*.dat` 向量索引格式 | 未解 |
| `.cso`（Watermark 的 DCT/resize 计算着色器）| 未反编译 |
| 模型文件完整性校验（是否有签名/CRC）| 未验证 |

---

## 8. 复现

```powershell
python jianying_rea2\kernel\scan_models.py       # 191 个权重 + mtime
python jianying_rea2\kernel\model_tree.py        # 目录树 + 每个目录大小
python jianying_rea2\kernel\model_headers.py     # 容器魔数
python jianying_rea2\kernel\ort_providers.py     # 六个 provider
python jianying_rea2\kernel\bytenn_runtime.py    # 推理 DLL + 按月份统计
```

原始清单：`kernel\_scratch\model-files.txt`（191 行，含大小与时间）、`model-tree.txt`（224 行目录树）、`model-headers.txt`、`ort-providers.txt`、`bytenn-runtime.txt`。