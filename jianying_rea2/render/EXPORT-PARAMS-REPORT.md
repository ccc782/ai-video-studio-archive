# 导出参数面（A2，静态字符串实证）

> 目标：JianyingPro 11.6.0.14552
> 方法：`cccreator.dll` / `VECreator.dll` / `videoeditor.dll` / `ffmpeg.exe` / `avcodec-61.dll` 字符串扫描
> 原始命中：`render\EXPORT-PARAMS.md`（52 KB，204 条有效行）、脚本 `render\export_params.py`
> 分档：【实测】字符串直读；【推断】由字符串推出

---

## 0. 一句话

它**不是简单地调 ffmpeg 命令行**：视频编码走**三套并行实现**——自研编码参数层（x264/x265 风格 API）、硬件编码器（QSV/AMF/NVENC 各自的属性接口）、以及少量真正的 ffmpeg 命令行拼装（`-b:v/-minrate/-maxrate/-bufsize/-onepass_fast`）。
码控支持 **CBR / ABR / VBR / CRF / CQP** 五种，且有完整的参数互斥校验。

---

## 1. 支持的编码器（字符串实测）

```
h264_qsv      hevc_qsv        ← Intel QSV
h264_amf      hevc_amf        ← AMD AMF（本机 A 卡，实际走这条）
mccf nvenc hevc encoder       ← NVIDIA NVENC
av1_u3f?（疑似 av1_amf）      ← AV1 硬件
qsv_jpeg / nv_j               ← 缩略图（JPEG 硬件编码）
SvtAv1Enc.dll                 ← AV1 软编（第三方）
ByteVC1_dec.dll               ← 字节自有解码
```

【推断】编码器选择逻辑：`h264/hevc × {qsv, amf, nvenc}` 三族 + AV1 软编；没有 libx264/libx265（上一轮已实测包内 strings 为 0）。

---

## 2. 码控模式（实测原文）

```
"invalid target br, bitrate should larger than 0 for cbr/abr/vbr mode, input br = %d"
"invalid max bitrate, should not less than average bitrate for one frame, maxvbvbr =%d"
"invalid vbvbuffsize, ... set to one frame size %d"
"target br not use when crf enable, set to 0"
"cbr/abr/vbr switch to Crf/CQP mode are not support, keep origin mode"
"disable VBV and bitrate limitation for CQP mode"
"disable bit rate limitation for CQP mode"
"maxqp %d > maxqp %d, set to maxqp"
"minrate overflow %d" / "maxrate overflow %d" / "VBVBufferSize overflow %d"
```

→ **五种模式**：`CBR`、`ABR`、`VBR`、`CRF`、`CQP`。
→ 关键规则：CRF 下 `target br` 强制置 0；CQP 下 VBV 与码率限制全部关闭；CBR/ABR/VBR 不允许热切到 CRF/CQP（保持原模式）。

---

## 3. GOP 与编码细节参数（实测）

```
gop_size            video_gop_size
keyint  min-keyint  keyint-min       ← H.264/HEVC 关键帧间隔与最小间隔
scenecut            lookahead
fpp                 multislice  numslice      ← 切片并行
refs                bframes
tuneiqp             tuneidur
roimaxqpgap  roiinitqpoffset  iper           ← ROI 编码（区域质量）
vbvinit  vbv-init   vbvbuf  vbv-bufsize      ← VBV 缓冲
vbvmaxbr  vbv-maxrate  max-rate  minrate  min-rate
bitrateInkbps
```

→ 这是 **x264/x265 参数体系**（`keyint`/`min-keyint`/`scenecut`/`bframes`/`refs`/`vbv-*` 全是 x264 的命名习惯），说明它要么直连 libx264/x265 API（静态链接进 cccreator），要么自研编码器沿用了同一套参数命名。
→ 另有 **ROI 编码**（`roi*`）——按区域给不同 QP，这是"主体优先"画质策略的实现位。

---

## 4. 硬件编码器接口（实测）

### NVENC（走 TM 属性表）

```
TMAttribute_encode_look_ahead
TMAttribute_nvenc_b_frame_ref_mode
TMAttribute_encode_lossless
TMAttribute_nvenc_access_unit_delimiters
TMAttribute_use_global_header
failed to alloc compressed frame!
```

### QSV / AMF

```
-rc.vbr.hevc_qsv        ← 真拼 ffmpeg 参数
h264_qsv / hevc_qsv / h264_amf / hevc_amf
```

ffmpeg 命令行拼装片段（实测原文，`.` 是不可打印字节）：

```
...videoedit.......yuv420p.-threads....-b:v........-minrate........-maxrate........-bufsize........-onepass_fast...-rc.vbr.hevc_qsv...-keep_
```

→ 存在一条 **"拼 ffmpeg 参数并调 ffmpeg.exe / 内嵌 ffmpeg 库"** 的路径，用于 QSV 等场景；同时 NVENC/AMF 走自己的 SDK。

---

## 5. 画质自评估（实测）

```
"SSIM for %c... Y:%f U:%f V:%f Global:%f Ave:%f"
"bitrate:%6.2f  SSIM Y:%f U:%f V:%f Global:%f Ave:%f"
"frame %c:%-5d Avg QP:%4.1f%%  Weighted P-Frames: Y:%.1f%% UV:%.1f%%"
"Total Frames: %d, pure encoding time: %dus, %ffps"
```

→ 导出/编码过程内部**逐帧算 SSIM 与平均 QP**，并统计 pure encoding time。这不是普通导出器会做的事，说明它有**质量控制回路**（例如"智能码率"用 SSIM 决定是否降码率）。
→ 和上一轮发现的 `smartcodec_v1.nnet`（按编码器×分辨率各一枚 0.2 MB 小模型）对得上：**模型预测码控参数，SSIM 做验收**。

---

## 6. 与"导出界面"的对应（推断，映射到已知字段）

| 界面项 | 底层 |
|---|---|
| 导出分辨率 | `--short-side`/`width/height` + `upscale-resolution --mode {1080p,2k,4k}`（算法侧）|
| 帧率 | `fpsNumerator/Denominator`（globalSetting）+ `ai-frame-interpolation --fps {30,50,60}` |
| 码率选择（推荐/自定义） | `bitrateInkbps` + `maxrate/minrate/vbvbufsize` |
| 编码格式（H.264/HEVC/AV1） | `h264_*/hevc_*/av1_*` 三族 |
| 硬件加速开关 | `hardwareEncodeEnable`（globalSetting，实测 true）|
| 导出范围 | `config.export_range`（草稿字段）|
| 带标记导出 | `exportMarkFlowSwitch`（globalSetting，实测 true）|

---

## 7. 未解

| 项 | 状态 |
|---|---|
| 导出预设档位表（"推荐/更高/更小文件"对应的具体码率数值） | 未找到成表字符串，可能在云端配置或 UI 资源 |
| `smartcodec_v1.nnet` 的输入输出（预测 QP？预测码率？） | 未验证 |
| ROI 编码的 ROI 从哪来（人脸？主体检测？） | 未验证 |
| 是否自带 x264/x265 静态库 | 【推断】没有（包内无 libx264/x265 字符串），但 `keyint/vbv-*` 参数名仍在，可能只是参数命名沿用 |
| AMF 实际生效路径（本机 A 卡） | 只看到 `h264_amf/hevc_amf` 字符串，未动态验证 |

---

## 8. 复现

```powershell
python jianying_rea2\render\export_params.py     # 重新扫字符串
python jianying_rea2\render\show_export.py       # 只看有意义的命中
```