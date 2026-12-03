# 剪映原生方案 vs 开源等价（AIGC 已排除）

> 目标：JianyingPro 11.6.0.14552，采样 2026-11-24
> 只回答一件事：**每项能力剪映自己到底用什么在算**。开源替代放最后一列，是备选不是主菜。
> 证据级别：**【确定】** 有魔数/配置文件/op 统计支撑；**【部分】** 只能靠文件名+体积+零散层名；**【未知】** 内部符号被剥，推不出来。
> 原始数据：`kernel\_scratch\onnx-ops.txt`、`bytenn-layers.txt`、`model-tree.txt`、`model-headers.txt`

---

## 0. 先说清三层底

### ① 两套格式
| 格式 | 谁在用 | 结构证据 |
|---|---|---|
| **ONNX**（标准）| 本地 ASR 四个模型、CLIP | 能列出 op 表（见 §1） |
| **byteNN**（自研）| 其余全部视觉/音频模型 | `BM` 魔数 + 混淆前缀 16B + 明文 `name/version` 段 + 权重块 |

byteNN 内部**层名被剥**：实测 15 个代表性模型，只有 `mobilevos`(encoder/GRU/decoder)、`tt_interactive_matting`(vit/GRU)、`lens_vfi`(vit/fc×85)、`tt_freid`(ViT/fc×88)、`tt_hand_kp`(vit) 泄漏了拓扑关键词，其余只命中 `fc`/`matting`/`norm` 这种通用串。→ **架构只能"部分确定"**。

### ② 两套推理后端
- **byteNN 栈**：`bytenn_dsp.dll`（DSP/HVX 21 处）、`bytenn_openvinowrapper.dll`（NPU 6 处）、`QnnHtp.dll`+`QnnSystem.dll`（高通 Hexagon）
- **ONNX 栈**：`onnxruntime.dll` 六 provider 全在（CUDA / TensorRT / DirectML / OpenVINO / QNN / CPU），`onnxruntime_providers_cuda.dll` 695 MB

### ③ 三类归属
- 有本地权重 → 能离线
- 只有 `editor-feature-*` 特性 key、无权重 → 云端
- 无卡无 key → UI 逻辑

---

## 1. 语音识别（唯一能完整看清的原生方案）

| 项 | 内容 |
|---|---|
| 文件 | `User Data\SupplysStore\local-asr-supplies\948AFCDD-…\` |
| 组成 | `asr-model-encoder.onnx` 154.6 MB + `asr-model-decoder.onnx` 90.3 MB + `asr-punc.onnx` 171.8 MB + `asr-model-classifier.onnx` 10.1 MB + `asr-punc-token.txt` + `asr-itn-fst.fst` + `meta.json` |
| 另一份 | `asr-cur-model/model` 694.7 MB（自研格式，无扩展名）+ `symbol.txt`/`label_map.txt` |
| 下载时间 | **2026-03-11**（8 个月未变） |

**op 统计（【确定】）**

```
encoder   MatMul 2800 · Mul 3728 · LayerNorm 303 · Conv 250 · Softmax 250 · RNN 14 · GRU 10 · Gemm 1
decoder   MatMul 1084 · LayerNorm 201 · LSTM 15 · GRU 8 · RNN 5 · Softmax 82 · ConvTranspose 6
punc      Conv 168 · ConvInteger 12 · DynamicQuantizeLinear 61 · Softmax 60
CLIP      MatMul 3167 · LayerNorm 1489 · Softmax 120 · DynamicQuantizeLinear 99
```

→ **原生方案 = 非流式 Conformer/Transformer 编码器 + LSTM 解码器（端到端，非 Whisper）**，标点是独立的 CNN+量化模型，另有 ITN FST 做数字/时间归一化。
→ CLIP 是 **ViT-B/16 量化版**（182 MB，`chinese-clip-vit-base-patch16`）。

| 开源替代 |
|---|
| Whisper / SenseVoice / Paraformer（若要求对齐同一套 punc，可用 CT-Transformer 标点） |

---

## 2. 抠像 / 分割（原生方案部分确定）

| 能力 | 剪映原案（文件 / 大小 / 证据） | 开源替代 |
|---|---|---|
| 视频对象分割 | `tt_mobilevos/mobilevos_v1.1.model` 11.15 MB · **【部分】层名命中 `encoder`+`GRU`+`decoder`** → 带记忆的 VOS 网络 | SAM2 / MobileSAM |
| 交互式抠像（笔刷）| `tt_interactive_matting/tt_interactive_matting_v1.0.model` 10.53 MB · **【部分】`vit`+`GRU`+`fc×62`** → ViT 骨干 + GRU 传播 | SAM2（交互分割）+ 自研传播 |
| 视频抠像 | `mattingmodel/tt_matting_video_v1.0.model` 5.64 MB + `tt_matting_video_gru_v1.0` 3.44 MB（**GRU 版**） | RVM / InSPyReNet |
| 显著性抠像 | `saliency_matting_v1.0` 6.74 MB + `video_saliency_seg_bce_v1.0` 3.79 MB | BiRefNet / U²-Net |
| 人像抠像 | `tt_salient_human/tt_salient_human_v1.0.model` 1.39 MB | MODNet / RVM |
| 通用显著性 | `saliency_seg_model/bingo_saliency_seg_v1.0` 3.65 MB | BiRefNet |
| 抠像收边 | `tt_matting_v15.0` / `tt_matting_big_v15.0` 各 0.20 MB（轻量后处理网）| 引导滤波/羽化 |
| 色度抠像 | 无神经网络（纯色域算法）| ffmpeg `chromakey` |
| 深度 | `depthmodel/tt_depth_estimation_v3.0.model` 1.15 MB · 【部分】`fc×10` | Depth-Anything / MiDaS |

---

## 3. 人像 / 美颜 / 美体

| 能力 | 剪映原案 | 开源替代 |
|---|---|---|
| 一键美颜 | `facebeautifymodel/tt_facebeautify_v2.0.model` **0.55 MB**（极小 → 轻量 CNN 修图）| 双边/引导滤波磨皮 |
| 皮肤区域 | `skin_seg/tt_skin_seg_v5.0` 0.25 MB + `_video_seg_fp16_v1.0` 0.39 MB（**fp16 量化**）| PP-HumanSeg / DML CSR |
| 皮肤统一 | `models/skinunified_v1.0_size1.bytenn` 1.86 MB | 同上 |
| 人像 GAN | `bingo_facegan_model/female_gan_v3.0.model` 5.10 MB | GPEN / CodeFormer |
| 人脸关键点 | `facefitting/tt_facefitting1256_v2.0` 0.63 MB + `1220_v2.0` 0.52 MB（**1256/1220 点**，不是 68/106）| InsightFace 106/468 点 |
| 3D 人脸 | `tt_facefitting_3d/tt_facefitting_3d_v6.1.model` 2.00 MB | 3DDFA-V2 / DECA |
| 人体解析（美体）| `humanparsingmodel/tt_human_parsing_for_jianying_v1.0.model` 0.73 MB | SCHP / PP-HumanSeg |
| 骨骼 | `skeleton_model/tt_skeleton_v7.0.model` 0.38 MB | MediaPipe Pose / RTMPose |
| 头发 | `hairparser/tt_hair_v11.0.model` 0.08 MB | BiSeNet face-parsing |
| 头部 | `headsegmodel/tt_headseg_v6.0.model` 0.04 MB | 同上 |
| 手部 | `handmodel/tt_hand_kp_v6.0` 0.33 MB + `tt_hand_gesture_v11.0` 0.21 MB + `tt_hand_det_v11.0` 0.06 MB | MediaPipe Hands |
| 眼神修正 | `idream/tt_eyegrad_v1.0.model` 0.93 MB + `tt_eyefitting/tt_eyefitting_v1.0` 0.10 MB | 自研（无成熟开源对标）|
| 人脸特征（聚类/识别）| `freidmodel/tt_freid_v2.0.model` 11.82 MB · **【部分】`ViT`+`fc×88`** | InsightFace ArcFace |
| 人脸验证 | `faceverifymodel/tt_faceverify_v7.0.model` 4.14 MB | ArcFace |
| 人脸聚类 | `faceclustingmodel/douyin_leader_v1.0` 3.10 MB + `tt_bigbrother_v6.0` 1.59 MB | DBSCAN + ArcFace |
| 性别转换 | `tt_gendergan/tt_gendergan_v4.2.model` 4.34 MB | StyleGAN 系 |
| 漫画风 | `mangamodel/ap_manga_v1.0.model` 2.92 MB | AnimeGANv3 |

---

## 4. 画面增强

| 能力 | 剪映原案 | 开源替代 |
|---|---|---|
| AI 补帧 | `interpolation/lens_vfi_v1.0.model` 10.05 MB · **【部分】`vit`+`fc×85`** → ViT 骨干 VFI；mac 版为 `umvfi.bundle/umvfi.metallib`（Metal 着色器）| RIFE / FILM |
| 画面降噪 | `noise_reduction/nn_denoise.bytenn` 0.24 MB（`BM` 容器）| 自研或 DnCNN |
| 视频去闪 | Win 侧走算法库；mac 版 `deflicker.bundle/deflicker.metallib` | ffmpeg `deflicker` |
| 场景/镜头分割 | `alg_scene_normal/bingo_scene_normal_tt_v2.1` 5.14 MB + `models/jy_compressShotDetectBackbone_v1.0` 3.90 MB + `PredHead` 4.44 MB（**backbone+head 分离**）| TransNetV2 / PySceneDetect |
| 目标追踪 | `object_tracking/bingo_objectTracking_v1.0.dat` 0.16 MB（**明文自研格式**）| OSTrack / ByteTrack |
| 智能编码 | `v1-models`/`v2-models`：`h264_1080/720`、`hevc_1080/720(_B/_nob)` 各一枚 `smartcodec_v1.nnet`（0.2–0.3 MB）→ **按编码器+分辨率各训一个码控小模型** | 无成熟开源对标 |
| 隐形水印 | `invisible_watermark/win_lens_wm_embed_model_c4_v2.bytenn` 0.76 MB + `mac_…` + `fast_dct_8x8.cso` / `resize_bilinear_align_*.cso`（DCT 频域嵌入）| 无开源对标（水印方案是自研）|
| 超分/画质提升 | **未找到本地权重**（`upscale-resolution --mode {1080p,2k,4k}` 有命令无模型）→ 判定云端或动态下载 | Real-ESRGAN / SwinIR |
| 智能打光 | **无权重**，只有 `smart_relight` 特性 key | IC-Light |
| AI 消除/扩展/运镜/背景填充 | **无权重**，只有 `editor-feature-*` key | LaMa / SD-inpaint |

---

## 5. 音频

| 能力 | 剪映原案 | 开源替代 |
|---|---|---|
| 回声消除（录音）| `aec/aec44k_v1.2.model` 0.85 MB + `aec44k_resnet_echo_cancellation_v1.2` 0.29 MB（**文件名直给 ResNet 结构，44.1kHz**）| WebRTC AEC3 |
| 音频事件检测 | `audiomodel/aed40_10m.model` 9.33 MB（**40 类事件、10M 参数级**，名字直给）+ `aed_pets_v3.0` 4.76 MB | PANNs / BEATs |
| 句子评分 | `audiomodel/sentence_score_v1.0` 6.04 MB + `v1.1` 4.53 MB | 无直接对标 |
| 流式端点检测 | `bt_streaming_espresso_v1.2` 0.53 MB + `bt_espresso_mobile_offline_v1.4` 0.38 MB（**Espresso 流式**）| Silero VAD |
| 音乐→氛围 | `music2vibes/music2vibes_video_mobile_v1.0` 4.84 MB + `_match_mobile_v1.0` 0.68 MB（**双模型：抽取 + 匹配**）| CLAP / MERT |
| 人声分离 | 无本地权重（`draft algo sound-separation` 走服务）| Demucs / UVR |
| TTS 音色 | 无本地权重（`--speaker` 是 SAMI voice id）| CosyVoice / GPT-SoVITS |

---

## 6. 数字人 / 3D

| 能力 | 剪映原案 | 开源替代 |
|---|---|---|
| 3D 数字人 | `avatar3d/tt_avatar3d_v4.0.model` 10.04 MB | 3DGS / SMPL-X 系 |
| 数字人驱动 | `avatar_drive/tt_avatar_drive_v1.0.model` 0.60 MB | LivePortrait |
| 3D 贴纸人 | `Cache\effect\model\tt_avatar3dsticker_v4.0…` 6.46 MB（**2026-11-04 才下**）| 无对标 |

---

## 7. 一句话总结“它原先用什么”

1. **视觉侧是自研 byteNN 小模型群**：模型都不大（0.04–11.8 MB，唯一 CLIP 182 MB），走 DSP/NPU/GPU 三路，**不是**把大模型塞进客户端。
2. **ASR 是自研 Conformer + LSTM 解码 + 独立 CNN 标点**，不是 Whisper；而且这份 2026-03 的包一直没换。
3. **凡是“大能力”（超分/打光/消除/扩展/运镜/数字人/人声分离）本地都没有权重**——客户端只有命令和特性 key，算在云上。
4. **最容易被低估的是 smartcodec**：给每个编码器×分辨率组合各训一个 0.2 MB 的码控小模型，这是它“同画质体积更小”的直接原因。

---

## 8. 未证

| 项 | 状态 |
|---|---|
| byteNN 内部拓扑（除 mobilevos/interactive_matting/lens_vfi/freid/hand_kp 外）| 层名被剥，推不出 |
| `asr-cur-model/model`（694 MB 自研）是什么 | 未识别，可能是量化流式 ASR |
| `smartcodec_v1.nnet` 的输出（码率/QP 预测？）| 未验证 |
| 超分、打光的权重是否在 `Cache\effect\model` 动态下载 | 当前缓存里没有 |
| `ptl_*.dat` 向量索引格式（抖音视频搜索用）| 未解 |