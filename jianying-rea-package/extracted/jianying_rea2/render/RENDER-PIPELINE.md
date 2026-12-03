# 剪映专业版 11.6.0.14552 渲染/合成/导出流水线机制（RENDER-PIPELINE）

> 只读静态分析产物（本机无 Ghidra/IDA，退回 PE 结构 + 导入/导出符号 + 内嵌字符串 + 资产文件逆向）。
> 标注：**【实测】** 本机文件直接证据；**【文档】** 二进制内嵌的源文件路径/类名/字段名自证；**【推断】** 结构一致性推导。
> 配套：`ASSET-FORMAT.md`（资产语法）、`samples\`（样本）、`_tools\`（解析脚本）、`_tools\out\`（导出/字符串 dump）。

---

## 0. 参与渲染的实体（先认人）

| 实体 | 角色 | 证据 |
|---|---|---|
| `JianyingPro.exe` (438 KB) | 启动器/Qt 外壳 | 【实测】 |
| `videoeditor.dll` (72 MB) | **导出引擎宿主**：`lvve`(Lyra VE) 命名空间 + `lyra` 服务总线 + `vesdk::ccmodel`；直接调 FFmpeg | 导入 `avcodec/avformat/avfilter/avutil/swscale/swresample` + `cccreator` + `clipflow_sdk`【实测】 |
| `cccreator.dll` (158 MB) | **真正的渲染内核**：VESDK/ttvenative 的图引擎 + AGFX 渲染后端 + AmazingEngine 特效 + Bach 算法 SDK + Swing 时间线 | 内嵌源路径 `C:\79014\CCCreator\ttvenative\…`、`…\Effect\Dependencies\AGFX\amazing_engine\…`【文档】 |
| `lens.dll` (88 MB) | 算法运行时（Bach/Lens 模型推理、D3D11/OpenCL/CUDA 互操作） | `D3D11CreateDevice`、`clCreateFromD3D11Texture2D`、`cuGraphicsD3D11RegisterResource`、`fastcv`【实测】 |
| `VECreator.dll` (272 MB) | **不是渲染器**：特效资源平台客户端（`effectplatform@davinci::loki/heycan`，素材/模板下载与授权） | 导出符号几乎全是 `ResourceFetchCallback<VEffect@loki@effectplatform@davinci>`【实测】 |
| `VEAngle\libGLESv2.dll` + `libEGL` | **ANGLE**：GLES2/3.1 → D3D11 翻译层 | `dxgi!CreateDXGIFactory1` + 动态取 `D3D11CreateDevice` + `EGL_PLATFORM_ANGLE_TYPE_D3D11_ANGLE` + `D3D11ON12`【实测】 |
| `opengl32sw.dll` (19 MB) | Mesa 软件 GL，兜底（无可用 GPU 时）【推断】 |
| `opengl32sw`/`D3DCompiler_47.dll` | 运行时编译 shader：`D3DCompile`（cccreator/lens 都导入）【实测】 |
| FFmpeg 系（`avcodec-61` 等） | 解封装 / 解码 / 滤镜 / 缩放 / 编码 | `videoeditor.dll` 直接导入 60+ 个 `av*` 函数【实测】 |
| `ByteVC1_dec.dll` | 字节自有编码（ByteVC1）解码 | cccreator 导入其 26 个函数【实测】 |
| `SvtAv1Enc.dll` | SVT-AV1 软件编码器 | cccreator 导入 10 个函数【实测】 |
| `nvjpeg64_12.dll` / `libvpl.dll` / `onnxruntime*.dll` / `openvino*.dll` / `Qnn*.dll` | JPEG 硬解 / Intel oneVPL(QSV) / 模型推理后端 | 【实测】文件存在 + cccreator 中 `TENvjpegProcessor`、`TEIntelEncoder`【文档】 |

---

## 1. 资产语法：`.material / .xshader / .scene / .mesh / .rt` 是什么

> 详见 `ASSET-FORMAT.md`。这里只给"机制上必要的结论"。

1. **不是资源文件，是序列化的引擎场景图**【实测】。9 种扩展名共用容器 `"%SerializedFormat%@\n"` + `u32 ver` + `u32 objCount` + 36B 保留 + `objCount × [u32 id][u32 typeMark][u32 len][payload]`；939/939 文件按"目录+载荷连续"精确铺满（`_tools\parse_serial.py verify`）。
2. **对象载荷是"字段哈希→值"表**：`[typeMark][schemaVer=2][fieldCount]` + 字段 `[fieldMark][len][带类型变体]`【实测】。
3. **同一 schema 有 YAML 与二进制两种编码**，YAML 版可读（`--- !Material/!XShader/!Scene/!ScreenRenderTexture`），二进制版把字段名换成 32 位哈希【实测】。YAML 版就是"字典"。
4. **引用关系**（一条完整链，来自 `Curves` 包实测）：

```
main.scene(Scene) ──entities──► Camera ──renderTexture──► rt/LUTR.rt (1024×1 RGBA8)
                                   │
                                   └─ MeshRenderer ──► material/curveLutR.material
                                                          ├─ xshader → xshader/curveLutR.xshader
                                                          │             └─ shaders/curveLutR-0-ecac/gles2/1a25.{vert,frag}
                                                          └─ properties → rt/LUTR.rt (作为 sampler lutY/lutR/…)
                              ScriptComponent ──► lua/SeekModeScript.lua   （setVec2Vector("controlPoints"), setInt("pointsNums")）
```
5. **shader 的 uniform 从哪来**：只有两个来源【实测】——
   * `.material` 的 `properties`（PropertySheet：`floatmap/vec2map/vec3map/vec4map/mat4map/texmap/intmap`），属性名与 GLSL `uniform` 名**逐字一致**（实测：`intensityY`、`lutB`、`u_inputTexture`、`GainR`、`inputImageTexture`）；
   * 引擎保留槽 `share://input.texture`（上游画面）+ 资源路径 `image/*.png`。
6. **滑杆如何变成 shader 参数**（三段式，全文实测见 ASSET-FORMAT §6.2）：
   `ImageBusinessSlider.json`（值域/绑定实体/属性）→ `ImageBusinessSlider.lua`（`SetEffectIntensity` 事件 + 分段线性 remap）→ `.material` 属性 →(`.xshader` 语义绑定)→ GLSL uniform。
   例：亮度滑杆 0..100 → 0..1 → 两段折线（0.65 折点）→ `light ∈ [-1,1]` → `u_brightnessParam` → `1-pow(1-x,p)`。
7. **`DefaultAdjustBundle` 的组织**：41 个"单调节项包" + 3 个合并包（`FC`=新版合并、`merge_all_adjust_color`=一键调色、`clear`），每包固定骨架 `config.json + algorithmConfig.json + AmazingFeature/{main.scene, lua, material, mesh, rt, xshader, shaders}`【实测】。同名参数有 `_v1/_v2/_v3` 多代并存 → 运行时按草稿里的版本号选包【推断】。

---

## 2. 着色器即特效：5 类算法核心

> 全部原文摘录自 `samples\frag_*.frag`。**整条特效链工作在 RGB（RGBA8）空间**，YUV 只存在于链路两端（见 §3）。

### 2.1 调色：合并调节（`frag_combine_colorAdjust.frag`，215 行）

单个 fragment 里按 `u_enableXxx` 开关串联 8 个算子，顺序固定：

| 算子 | 核心公式 | 参数 |
|---|---|---|
| 亮度 | `p>0: p=1+b*5` / `p<0: p=1/(1-b*2.5)`；`rgb = 1-pow(1-rgb,p)`（把 `y=x^p` 绕 (0.5,0.5) 旋转 180°） | `u_brightnessParam` |
| 对比度 | `c<=1`：线性 `c*(rgb-pivot)+pivot`；`c>1`：**sigmoid + 导数补偿**：`1/(1+exp(-k(x-pivot)))+pivot-0.5`，再用 `(pivotSlope-k)/sideSlopeDiff` 的平方做二次修正，防止高光/暗部被推死 | `u_contrastParam, u_contrastPivot, u_contrastXFactor, u_contrast{Left,Right}{Diff,SlopeDiff}, u_contrastPivotSlope` |
| 饱和度 | 亮度权重向量 `vec3(0.208540,0.702086,0.089374)`；`adjustVec = L*(1-s) + e_i*s`，`out_i = dot(rgb, adjustVec)`（就是一列 3×3 矩阵，等价 Rec.709 亮度守恒） | `u_saturationParam` |
| 高光 | `t=1-c`；`1 - pow(t,p) - (p-1)*(t²-t³)` | `u_highlightParam` |
| 阴影 | `pow(c,p) + (p-1)*(c²-c³)` | `u_shadowParam` |
| 黑白 | `slope*c + bias` | `u_blackWhiteSlope/Bias` |
| 色温色调 | 3 个 3×3 行向量点乘（色偏矩阵） | `u_temperatureTint{Red,Green,Blue}Vec3` |
| 褪色 / 光感 | **3D LUT**：`applyLut3D(color, tex, 17,17,17,1)` | `u_fadeMaxTexture / u_lightSensationMin/MaxTexture` |

**3D LUT 的排布是硬结论**【实测】：注释写明"ordinary 512×512 3D LUT: gridSample=64, gridNum=8"；代码用 `17,17,17,1` → **17×17×17 cube 展平成 289×17 的 2D 纹理**，采样时 `gridIndex=floor(b*288)`，在 `gridPos` 里对 R/G 双线性、对 B 线性插值。

### 2.2 曲线：**不是逐像素查表，而是先把曲线"烘"成 LUT**（两个 pass）

* **烘焙 pass**（`frag_curve_lut_bake.gles2.frag`，155 行）：fragment 只跑在 `y∈[0,1]` 的 1D 区间，
  `uniform vec2 controlPoints[75]; uniform int pointsNums;`
  `genBezierY(x)`：先线性夹两端，再找落在哪段控制点之间（每 3 个点 = 一段），用 `computeT2()`（**对 x 做 20 次二分反解 Bezier 参数 t**，容差 `ESP=5e-5`）求 t，再 `Bezier(p0.y..p3.y, t)` 得到 y。
  输出 `floatToVec4(y)` —— **把 1 个 float 编码进 RGBA4 通道**：`a=floor(|y|)/255, b=floor(fract(|y|)*255)/255, c=fract(fract(|y|)*255), w=符号位`。这是在 RGBA8 上模拟 >8bit 精度的经典手法。
* **应用 pass**（`frag_curve_lut_apply.gles2.frag`，101 行）：`lutY/lutR/lutG/lutB` 四个 sampler +
  `intensityY/R/G/B`；R/G/B 各自 `last + (lut(src)-src)*intensity`，Y 走亮度：`ySrc=0.2126R+0.7152G+0.0722B`，增量按亮度加到 rgb 上；
  越界（src<0 或 >1）时用**边界斜率外推**（`BORDER_SLOPE_STEP=1/256`，斜率 clamp 到 ±10），所以曲线超出 0..1 不会硬裁。
* 数据侧对应 `rt/LUTR.rt = 1024×1 RGBA8`【实测】。

### 2.3 抠像（色度键，`frag_chromakey.frag`，123 行）

* 输入 RGB → `rgb_2_yuv()`（BT.601 系数 + 0.5 偏置）→ 在 **UV 平面**做距离判定，同时用 HSV 作第二判据；
* `K_=clamp(3*(i-0.15),0,1)`、`K_ins=clamp(10*(i-0.05),0,1)` 控制"边缘收紧"；`sb`=背景色饱和度距离，据此自适应放大 UV 偏移 `offset_yuv`；
* `alpha = max(a_hsv, max(ay*weight_y, auv))` —— **YUV 距离 + Y 亮度差 + HSV 色相/饱和度三路取最大**；
* 有阴影项：`softEdge(30, shadow_, dis2)`，把背景色的暗部（阴影）保留为半透明；
* 输出 **`gl_FragColor = vec4(alpha,alpha,alpha,1.0)`**：matte 写进 RGB 三通道（不写 alpha）【实测】。
  → 后接 `rt/alpha.rt` + `smoothx.frag/smoothy.frag`（分离式高斯/形态学平滑，`smoothx.rt`），再进合成端。

### 2.4 模糊 / 形态学（`frag_dilate_erode_goldenspiral.frag`，91 行）

* **黄金角螺旋采样**：`mat2 _f2(2.39996) `（=黄金角），半径按 `r_{n+1}=r_n+1/r_n` 递增，**60 个 tap** 一次同时求 `max` 与 `min`；
* `kernelSize>=0` 取 max（膨胀），`<0` 取 min（腐蚀），负值还做 `pow(clamp(t-(max-src)*(|k|/5)), 1+|k|/4)` 的软过渡；
* `channel` 决定处理 alpha 还是灰度（`0.299R+0.587G+0.114B`）；
* 输出 `vec4(vec3(t7),1)*matte` —— 用于抠像边缘的羽化/去毛刺。
  高斯模糊则是两趟 1D（`GaussianBlurX/Y.xshader` 两个 pass，`macros: [GLOWSAMPLE]`），中转 `gaussianBlurMidRT.rt` 72×72 RGBA8【实测】。

### 2.5 混合模式 / 锐化 / 暗角 / 色轮

* **混合模式**（`frag_blendmode_softlight.frag`，87 行）：每个模式一套 `XxxBlendStraight` + `XxxBlendPreMul`（软光公式 + 直通/预乘两套 alpha 合成），并有 alpha 状态协商：
  `blendAlphaState`(1 预乘/2 直通) 与 `fgAlphaState/bgAlphaState` 不等时做 `rgb/=a` 或 `rgb*=a` 互转 —— **混合发生在 GPU，且 alpha 语义是运行时协商的**。
* **锐化**（`frag_sharpen_5tap.frag`）：5 tap（中心 + 上下左右），权重 `f=1+(|i|*4)*(0.65..1.2 随分辨率插值)`，`f3=(1-f)*0.25`；
  分辨率自适应项 `f2=(maxDim-1000)/2000` 说明**同一滑杆值在 1080p 和 4K 下锐化强度不同**。
* **暗角**（`frag_vignetting.frag`）：`uv=2uv-1`，`smoothstep(mix(1,r.x,|p|)*1.415, mix(1.4,r.y,|p|)*1.415, |uv|)`，正负强度分别向黑/白混合。
* **色轮**（`frag_primary_wheel_LGG.frag`，156 行）：Lift/Gamma/Gain/Offset 各带 `Y/R/G/B/S` 共 17 个 float + `LumaMix`，内部 `rgb2hsl/hueToRgb` 做色相域运算 —— **Log/一级校色轮是纯 shader 矩阵+gamma 运算，不是 LUT**。

### 2.6 "拖滑杆"→"shader 参数"的通用机制（5 类统一）

| 层 | 载体 | 谁消费 |
|---|---|---|
| UI 值 | 事件 `Amaz.AppEventType.SetEffectIntensity`, args = `(属性名, 值)` | Lua 脚本 |
| 业务映射 | `ImageBusinessSlider.json` 的 `maxValue/minValue/materialValue/entityName` + Lua 里的 `remap/折线` | `.material` 属性 |
| uniform | `.material` PropertySheet（按名与 GLSL 对齐） | `.xshader` 的 semantics/反射 |
| GPU | `glUniform*` / `glTexImage2D` | GLES(ANGLE) 或 D3D11 |

非滑杆类参数（曲线控制点）走 `setVec2Vector/setInt`（Lua → 材质 → uniform 数组），说明**引擎反射了 uniform 类型并按声明注入**。

---

## 3. 解码 → 合成 → 编码的数据通路（每条带证据）

### 3.1 总览（证据全在 `cccreator.dll` 内嵌源路径）

【文档】`cccreator.dll` 字符串里保留了完整的编译期源路径（`C:\79014\CCCreator\…`），这是本次最硬的证据来源，等价于拿到模块清单：

```
解封装   veffoundation/…/TEFFMpegAVStreamMuxer.cpp · TEDemuxCachePool.cpp · TEDemuxProcedure.cpp
         ccfoundation/src/codec/reader/videoreader/demuxer/demuxers/mp4/TEMP4Demuxer.cpp (+ TEBMFFExtractor)
解码     …/decoder/windows/TEFFmpegHWDecoder.cpp · TEFFmpegD3D11Decoder.cpp · TEFFmpegDXVA2Decoder.cpp
         · TEFFmpegD3D12Decoder.cpp · TEIntelDecoder.cpp · TEVideoDecoderWin.cpp · TEDecoderReuseAssessment.cpp
         · ../../ByteVC1_dec (ccfoundation/src/3rd/windows/ffmpeg_extend/bytevc1dec/libbytevc1_dec.c)
帧/纹理  ccfoundation/src/videoframe/windows/TED3D11VideoFrame.cpp · TED3D11YUVVideoFrame.cpp · TED3D9VideoFrame.cpp
         · TECudaVideoFrame.cpp · TEOpenGLVideoFrame.cpp · TEFFmpegVideoFrame.cpp · TEAVFrameAllocatorWin.cpp
         · codec/base/vecodec/decoder/windows/TED3D11Allocator.cpp
互操作   videoframe/windows/utils/TED3D11GLInterop.cpp · TED3D9GLInterop.cpp · TEDXGLInterop.cpp
         · codec/utils/windows/TEGPUResourceAngleD3D.cpp · AGFX/…/RenderLib/D3D11/AngleInteropD3D.cpp
色彩转换 renderer/opengl/TECoreGLNV12ToRgbaRenderer.cpp · TECoreGLYUV420ToRgbaRenderer.cpp
         · renderer/windows/TECoreD3D11RGB2NV12Renderer.cpp · TECoreD3D11ShaderRGB2YUVRenderer.cpp
         · videoframe/windows/utils/TED3D11VideoProcessor.cpp · TEIntelVPP.cpp
特效     Business/VideoEditor/SwingManager/{Manager,NodeGraphV2,RenderChain,Utils,Algorithm}/*
         Business/Base/RenderChain/RenderChainManager.cpp · AmazingSceneManager.cpp · AMGFeatureNode.cpp
合成     vegbubase/src/engine/graph/imp/TEGraph.cpp · TEUnitBase.cpp · TEUnitProcessor.cpp
         veffoundation/videoeffect/effects/TEVideoBlendEffect.cpp · TEMattingBlendEffectPCV2.cpp
         Business/…/AMGSwingBaseBlender.cpp · SwingAlphaStateContoller.cpp
编码     codec/base/vecodec/encoder/videoencoder/windows/{TENVEncoder,TENVEncoderBase,TEMTEncoder,TEIntelEncoder,TESVTAV1Encoder,TECodecLoader}.cpp
封装     vegbuimpl/unit/processor/video/TEMuxUnit.cpp · veffoundation/writer/{TEMCCFMediaWriter,TEMCCFMuxWriter,MediaWriterCreator,SESecondStreamWriterNode}.cpp
```

### 3.2 硬解/软解：FFmpeg + 三套硬件后端

| 结论 | 证据 |
|---|---|
| 解码器本体是 FFmpeg，走新版 send/receive API | `videoeditor.dll` 导入 `avcodec_send_packet/receive_frame/send_frame/receive_packet/open2/alloc_context3`【实测】 |
| 硬解支持 **DXVA2 / D3D11VA / D3D12 / Intel QSV** | `TEFFmpegDXVA2Decoder.cpp`、`TEFFmpegD3D11Decoder.cpp`、`TEFFmpegD3D12Decoder.cpp`、`TEIntelDecoder.cpp`【文档】；`avcodec-61.dll` 字符串含 `h264_dxva2 / h264_d3d11va / h264_d3d11va2 / hevc_* / vp9_* / av1_dxva2 / av1_d3d11va`【实测】 |
| NVDEC / CUVID 亦在 FFmpeg 构建里 | 构建串 `--enable-cuvid --enable-nvenc`【实测】 |
| 硬件帧直接用 D3D11 纹理承载（零拷贝） | `TED3D11VideoFrame.cpp`、`TED3D11Allocator.cpp`（FFmpeg `get_format` 分配器）、`TEAVFrameAllocatorWin.cpp`【文档】 |
| 硬件能力探测是独立模块 | `TEHardwareChecker.cpp`、`TEAMFChecker.cpp`（AMF 探测）、`TEGpuDeviceManager.cpp`、`TEDeviceGpuThresholdProxy_Win.cpp`【文档】 |
| 解码器复用/预热有策略 | `TEDecoderReuseAssessment.cpp`、`TEDecoderFrameCachePool.cpp`、`TEDecoderScheduling.cpp`、`TEGlobalPreloadDispatch.cpp`【文档】 |
| 字节自有编码走插件解码器 | `ByteVC1_dec.dll` 被 cccreator 导入 26 个函数；`libbytevc1_dec.c` 挂在 ffmpeg_extend 下；`TEByteVC1SeekContext.cpp`【实测+文档】 |

**FFmpeg 构建参数（原文，一行定生死）**【实测】`avcodec-61.dll` 内嵌 configure 串：
```
--target-os=win64 --enable-shared --disable-ffmpeg --disable-ffplay --disable-ffprobe --enable-w32threads
--enable-amf --enable-libmfx --enable-dxva2 --enable-libdav1d --enable-cuvid --enable-nvenc
--enable-filter=scale_d3d11 --disable-postproc --disable-filter=scale_cuda
--enable-decoder=h264 --enable-decoder=h264_qsv --enable-decoder=prores --enable-decoder=mjpeg_qsv
--enable-encoder=gif --enable-encoder=mjpeg_qsv --enable-libspeex --enable-libjxl …
```
→ 关键结论：**这个 FFmpeg 没编 libx264/libx265**；GPU 侧只开放 `scale_d3d11`（D3D11 纹理直接缩放），CUDA 版 scale 被显式关掉。

### 3.3 纹理格式：NV12/P010 进，RGBA8 中间，NV12 出

| 环节 | 格式 | 证据 |
|---|---|---|
| 解码输出 | 硬件帧 = D3D11 纹理（NV12；10bit 为 P010），CPU 帧 = `AV_PIX_FMT_*` | `TED3D11YUVVideoFrame.cpp`；`cccreator` 字符串含 `NV12 / P010 / I420 / BGRA / YUY2 / Y210 / NV21 / YUV444 / YUV422 / Gray8` 等转换器名（`TECoreGL{RgbaToNv12,RgbaToI420,RgbaToYUY2,NV12ToRgba,NV21ToRgba,YUV420ToRgba,YUV422ToRgba,BgraToRgba,BgrToRgba,Gray8ToRgba}Renderer.cpp`）【实测+文档】 |
| NV12→RGBA 的换算方式 | 双平面纹理采样 + `uScaleAndOffset`(limited/full range) + `uColorConversionMatrix`(BT.601/709/2020) | 【实测】内嵌 shader：`layout(std140) uniform NV12toRGBABlock { vec4 uScaleAndOffset; mat4 uColorConversionMatrix; }`，以及 `texture2D(uSamplerTexture,uv).r*scale[0]-offset[2]*scale[0]` 形式的 Y/C 反量化代码 |
| 是否用 EGL 外部纹理直采 | 有：`#extension GL_OES_EGL_image_external[_essl3] : require`、`eglCreateImageKHR failed err=0x%x` | 【实测】 |
| 特效链内部 | **RGBA8（RGBA8Unorm）** | 【实测】`.rt` 的 `internalFormat/colorFormat = 43 = RGBA8`；所有 frag 都在 `texture2D(...).rgb` 上算 |
| 回编码前 | RGBA → NV12（GL 或 D3D11 两条） | `TECoreGLRgbaToNv12Renderer.cpp`、`TECoreD3D11RGB2NV12Renderer.cpp`、`TED3D11Postprocessing::RenderNV12`【实测+文档】 |
| 缩放/裁剪走 GPU | `TEGPUCropUnit.cpp`、`TEGPUCropWithNodeUnit.cpp`、`TECpuCropUnit.cpp`、`TECpuResizerUnit.cpp`、`scale_d3d11` | 【文档+实测】 |
| 10bit / HDR | 存在 PQ/HLG 全链路：`SDR2PQ / PQ2SDR / HLG2PQ / PQ2HLG / SDR2HLG / HLG2SDR / COLORHLG2HLG` 转换 shader + `uncharted2`、`pqEETF`（Hermite 样条）、`uPeekNits / uHDRMix / uUseHDRDisplaySettings` | 【实测】内嵌 shader 原文；`TEColorSpaceTool.cpp`、`determineMainColorSpaceForHdr`【文档】 |

### 3.4 GPU 后端：**GLES(ANGLE→D3D11) 为主，D3D11 原生用于转换/后处理，Metal 是 mac 版**

| 结论 | 证据 |
|---|---|
| 运行时 shader 是 **GLES2/GLES3.0/3.1/3.2** 四套变体 | 【实测】`.xshader` 里 `gles2`、`glsl20/30/31/32` 键；`AGFX/…/RenderLib/{GLES2,GLES30,GLES31}/RendererGLES*.cpp`、`CommandBufferGLES*.cpp`、`GLES2/ShaderPatcherV2.cpp`【文档】 |
| Windows 上 GLES 由 **ANGLE 翻译到 D3D11** | 【实测】`VEAngle\libGLESv2.dll` 导入 `dxgi!CreateDXGIFactory1`、动态解析 `D3D11CreateDevice`，字符串含 `EGL_PLATFORM_ANGLE_TYPE_D3D11_ANGLE`、`EGL_PLATFORM_ANGLE_D3D11ON12_ANGLE`、"Feature Level 9_3 or greater"；`.xshader` 有 `angleBinaryPrograms` 槽【实测+文档】 |
| 同时存在**原生 D3D11 渲染后端** | `AGFX/…/RenderLib/D3D11/RendererD3D11.cpp`、`AngleInteropD3D.cpp`、`ccfoundation/src/renderer/windows/TECoreD3D11*Renderer.cpp`、`rlutils/TERLD3D11TextureRenderer.cpp`、`texturemanager/d3d11/CCD3D11Device.cpp`【文档】 |
| Metal 后端只为 macOS 编进来 | `.xshader` 的 `metal` 变体 + `AmazingMetalFilter.cpp/AmazingMetalResourceParser.cpp`；Windows 侧文件里无 Metal 导入【实测+文档】 |
| Vulkan：**有代码路径，但不随包分发**（运行时动态加载系统 `vulkan-1.dll`），Windows 上不是默认后端 | 【实测】`cccreator` 字符串含 `vkCreateInstance`、`vulkan-1.dll`、`ensureVulkanTexture`、`Vulkan %d.%d.%d enabled`、`EGL_ANGLE_vulkan_image`、`D3D11 and Vulkan interoperability not supported`；安装目录无 `vulkan-1.dll`（不 P/E 导入）→ 动态加载，取不到则回退 D3D11 |
| GL 上下文是共享上下文 + 专用 GL 线程/队列 | `ccfoundation/src/glutils/windows/TESharedGLContext_windows.cpp`、`TEShareContextWinAttrb.cpp`、`threadpool/TEGLThread.cpp`、`taskqueue/TEGLTaskQueue.cpp`、`dispatch/queue/gl/TEDispatchGLSerialQueue.cpp`、`WGL` 由 `wglGetProcAddress` 取【文档+实测】 |
| shader 编译有两级缓存 | `glutils/TECoreGLProgramCache.cpp`、`rlutils/TERLPipelineCache.cpp`、`TEShaderBinaryCompileServiceImpl.cpp`（**多进程编译 shader 二进制**）、`VEShaderBinaryCompileWrapper.cpp`、`D3DWriteBlobToFile/D3DReadFileToBlob`【文档+实测】 |

### 3.5 合成：GPU、多 pass、按 layer/相机切分

* 合成单元是**渲染图**：`TEGraph.cpp / TEUnitBase.cpp / TEUnitProcessor.cpp / TEUnitBin.cpp / TEUnitSink.cpp`【文档】；一个"bin"= 一个可并行的子图（`TECompileBin`、`TEGPUPreProcessBin`、`TECPUPreProcessBin`、`TECompileTeeBin`、`TEExtractFrameBin`、`TESubSeqOutputBin`）。
* 场景内部合成靠 `Entity.layer` + `Camera.layerVisibleMask`（DynamicBitset）+ `renderOrder`【实测，见 ASSET-FORMAT §2.1】——即**每个特效/每个轨道段各自渲进自己的 RT，再按序混**。
* 混合：`TEVideoBlendEffect.cpp`、`TEMattingBlendEffect2/PCV2.cpp`、`AMGSwingBaseBlender.cpp`、`SwingAlphaStateContoller.cpp` + `Resources\MixMode\*\Library\ShaderData\…\shaderGLES\*.frag`（每个混合模式一个 frag，带预乘/直通两套）【文档+实测】。
* 稳定：`TESwingTextureUtilities.cpp`、`TEGPUSyncObject.cpp`（GL/D3D fence 同步）、`TETransPBOBufferUnit.cpp`（PBO 异步上传/回读）【文档】。

### 3.6 编码与封装：硬编优先，MCCF 自有容器 + FFmpeg 兜底

| 结论 | 证据 |
|---|---|
| 编码器按名查找，候选名硬编码在 DLL 里 | 【实测】`videoeditor.dll` 字符串块：`jpeg2000, matroska, libx265, hevc_mf, hevc_qsv, hevc_nvenc, hevc_amf, libx264, h264_mf, h264_qsv, h264_nvenc, h264_amf`；配套 `avcodec_find_encoder_by_name` 导入 |
| 四个硬件编码后端各有独立实现类 | 【文档】`TENVEncoder.cpp`(NVENC) / `TENVEncoderBase.cpp` / `TEMTEncoder.cpp`(MediaFoundation) / `TEIntelEncoder.cpp`(QSV/oneVPL) / `TESVTAV1Encoder.cpp`(SVT-AV1) / `TECodecLoader.cpp`(运行时加载) |
| AV1 软件编码用 SVT-AV1 | cccreator 导入 `SvtAv1Enc.dll` 10 个函数；`TESVTAV1Encoder.cpp`【实测+文档】 |
| Intel QSV 走 oneVPL | `libvpl.dll` 存在；avcodec `--enable-libmfx`、`h264_qsv/hevc_qsv/av1_qsv` 编码器串在【实测】 |
| 封装：自有 **MCCF** 容器 + FFmpeg muxer 两条路 | `TEMCCFMediaWriter.cpp`、`TEMCCFMuxWriter.cpp`、`TEMCCFHEICWriter.cpp`、`TEMCCFIOCryptor.cpp`、`MediaWriterCreator.cpp`、`TEFFMpegAVStreamMuxer.cpp`、`TEAVWriterNode.cpp`【文档】 |
| 写盘有加密 I/O（素材/代理） | `TEFFmpegIOCryptor.cpp`、`TEXORCryptor.cpp`、`TEBaseCryptor.cpp`、`TECryptorFactory.cpp`【文档】 |
| 图像导出走 WIC/nvjpeg/jxl | `TEMSImageEncoder.cpp`、`TENvjpegProcessor.cpp`、`jxl.dll`、`WindowsCodecs.dll` 导入【文档+实测】 |

**"导出"与"预览"共用同一图引擎，只是 sink 不同**：`TEPreviewGraph.cpp` / `TECompileGraph.cpp` / `TEGetFrameGraph.cpp` / `TEEditorGraph.cpp` 四个 graph 工厂，sink 分别是显示 / 编码写盘 / 取帧【文档】。

### 3.7 时间线 → 引擎模型

`draft_store`（718 导出符号）+ `vesdk::ccmodel`（784）→ `TEEffectClip / CCFilter / CCEffectClip`（`getPreRenderFilterEffectClip` 等）→ `TESwingManager` 接管逐帧求值【实测+文档】。
`CCVideoTransitionFilter / CCVideoCropFilter / CCTextStickerFilter / CCTransformFilter / CCRadiusCornerBorderFilter / CCObjectTrackerFilter / CCAiCutOutClipFilter / CCSmartLightingFilter / CCAudioCrossFadingFilter / CCVideoStableFilterEX / CCBefEffectFilter` —— **每个 filter 类对应草稿 JSON 里的一类效果**，`calcPreviewMd5()` 是它们的公共接口，用于**缓存键计算**【实测】。

---

## 4. 一键成片 / 智能裁切：本地推理 vs 云端

### 4.1 判定方法

对每个能力看三件事：**(a)** 本地是否有模型文件；**(b)** 是否有本地推理算子节点的图配置；**(c)** 是否存在对应的云算法客户端类。

### 4.2 本地模型推理（有证据链：模型文件 + 图节点 + 本地执行类）

| 能力 | 本地证据 |
|---|---|
| 镜头切分（SceneEditDetection） | 模型：`models\jy_compressShotDetectBackbone_new_v1.0_size0.bytenn`(2.3 MB)、`jy_compressShotDetectPredHead_new_v1.0_size0.bytenn`(1.2 MB) + `…_v1.0_` 旧版【实测】；图：`SceneEditDetection\config.json` 节点 `compress_shot_detect`，`sliding_window_size=7, img_feat_dims=128, post_process_threshold=0.35`【实测】；输入 `blit 96×96` + `array_buffer_producer`（滑窗缓存）【实测】 |
| 智能裁切/重构图（lvop_intelligent_crop） | 图：`face`(`tt_fsnew_base_jianying` 模型) → `nh_convert_to_tensor` → `nh_inference`(`nodehub_image_saliency`, num_thread=2) → `nh_style_transfer_post_process` → `nh_image_transform`【实测】；模型 `models\tt_fsnew_base_v2.0_size0.model`(1.3 MB)、`saliency_seg_model`(3.7 MB)【实测】 |
| 抠像/人像分割（含视频目标） | `models\mattingmodel`(7 文件/20 MB)、`tt_interactive_matting`(10.5 MB)、`tt_mobilevos`(22 MB)、`humanparsingmodel`、`headsegmodel`、`hairparser`、`skin_seg`【实测】；`matting_config\{ai_matting, ai_matting_gru, ai_matting_video_object, saliency_matting, custom_matting, interactive}\algorithmConfig.json` 六套图【实测】 |
| 人脸/美颜/表情/3D 头 | `facefitting`、`facebeautifymodel`、`tt_facefitting_3d`、`bingo_facegan_model`、`tt_gendergan`、`skeleton_model`、`tt_skeletonsquat_v9.1.model`、`handmodel`、`avatar3d`【实测】；算法适配层 `Business/Base/Algorithm/AlgorithmAdapter/{face,matting,faceFitting,headseg,skySeg,clothesseg,skinSeg,skeleton,avatardrive,manga,objectTracking,interactiveMatting}/…Adapter.cpp`【文档】 |
| 目标跟踪 / 视频插帧 / 去闪烁 / 降噪 / 防抖 | `object_tracking`、`interpolation`(10 MB)、`umvfi`、`deflicker`、`noise_reduction`、`freidmodel`(23.6 MB)【实测】；`TELensVFIAlgorithm.cpp`、`TELensDeflickerAlgorithm.cpp`、`TELensVideoDenoiseAlgorithm.cpp`、`TELensAntiShakeAlgorithm.cpp`【文档】 |
| 语音/音乐（转写、节拍、评分） | `audiomodel`(8 文件/31 MB：`aed40_10m`、`sentence_score`、`music2vibes`)、`aec\aec44k_v1.2`（回声消除）、`TEAudioBeatTracking.cpp`、`VEAudioBeatTracking.cpp`【实测+文档】 |
| 跑在什么后端 | `onnxruntime.dll`(12 MB) + `onnxruntime_providers_cuda.dll`(729 MB！) + `onnxruntime_providers_shared`；另有 `openvino.dll` + `openvino_intel_npu_plugin.dll` + `Qnn*.dll`(高通 NPU) + `bytenn_dsp.dll`/`bytenn_openvinowrapper.dll`；`.bytenn` 是字节自有推理格式【实测】 |
| 推理与渲染共享显存（零拷贝） | `lens.dll` 字符串：`clCreateFromD3D11Texture2D`、`clEnqueueAcquireD3D11ObjectsNV/KHR`、`cuGraphicsD3D11RegisterResource`、`clGetDeviceIDsFromD3D11NV`；`ccfoundation/src/codec/utils/windows/TEGPUResourceCUDA.cpp`、`TEGPUResourceAngleD3D.cpp`【实测+文档】 |
| 结果回灌渲染链 | 算法结果落盘/缓存后由 `TEAlgResultLoaderManager` / `VEAlgResultLoaderMgrImpl` / `TEAlgResultProcessUnit` / `TEMattingReaderUnit2` 送进图【文档】；`VEAlgorithmClip`、`TEBachMattingAlgorithm` 等【文档】 |

**结论**：**一键成片的"镜头切分/主体识别/裁切/抠像/跟踪/插帧/去抖/降噪/转写/节拍"全部有本地模型与本地图配置，是本地推理**（GPU 优先 CUDA/OpenVINO/CoreML-NPU，退化 CPU，`num_thread=2` 说明对小图做了线程预算）。

### 4.3 云端能力（有客户端类、无本地模型）

| 能力 | 证据 |
|---|---|
| AIGC 文生视频/图生视频、AI 素材生成 | 【实测】`videoeditor.dll`：`submit_id must be returned by lyra-cli media AIGC submit`、`jianying_generate_video`、`pc_aigc:v1:`、`create AIGC task timed out`、`[CommonMediaRunner]` 系列；`CCJsWrapperAIGCUtils.cpp`、`CCAIGCUtils.cpp`【文档】 |
| 云端搜索/素材理解（多模态） | `matin/src/Search/cloud_search/{cloud_service/cloud_video_scan_job, cloud_algorithm_job, cloud_text_embedding_job}.cpp` vs 同目录 `local_search/{local_search_job, multimodal_search_job}.cpp`——**云与本地两套并存**【文档】 |
| 云端抠像/云算法调度 | `vefoundation/algorithm/lens/cloudalgorithm/{TELensAlgoNetWorkImpl, TELocalLensAlgorithmVida, TELensFeRecognitionAlgorithm}.cpp`、`vegbuimpl/…/TELensAlgoDispatchBin.cpp`、`TELensLocalWebAlgorithmUnit.cpp`【文档】 |
| 转写/ASR | `VEASRFE.cpp`（ASR 前端）+ `speechsdk.dll` + `sscronet.dll`（TTNet 网络栈）【文档+实测】 |
| 数字人/TTS | `avatar_drive`、`grow-voice-api.dll`、`growvoice_crf_cutter.exe`【实测】 |
| 特效/模板资源 | `VECreator.dll` = `effectplatform@davinci` 资源平台客户端（`ResourceFetchCallback`、`VEffect@loki`、`heycan`）【实测】 |

**判定规则**（可复用）：`Resources\models` 有同名模型 + `algorithmConfig.json` 有对应 `type` 节点 ⇒ 本地；只有 `*NetWork*Impl` / `cloud_*_job` / `lyra-cli submit` 而无模型 ⇒ 云端；两者都有 ⇒ 混合（先本地、失败回落云端）。

### 4.4 `bench\score.dat`（63 KB）—— 设备打分表

【实测】目录里只有这一个文件，无模型；同族代码 `cfoundation/src/corebase/system/device_capability/win/{TEGpuDeviceManager, TEDeviceGpuThresholdProxy_Win, TEDeviceCPUThresholdProxy_Win, TEDaemonChecker}.cpp`、`ttvebase/src/resource/TEPerformanceCollectionCenter.cpp`、`bytebench.dll`/`bytebenchsdk.dll`。
→ **`bench` 是"跑分→能力分级"的阈值/分数表**，用于决定"这个机器能不能开某特效/某分辨率预渲染"，不是算法本身【推断，代号与目录名强吻合】。

---

## 5. 机制图：时间线 JSON → 帧调度 → 解码 → 纹理 → 特效链 → 合成 → 编码 → 封装

```
┌────────────────────────── 数据/配置层（磁盘） ──────────────────────────┐
│ draft_content.json (草稿, 不读)   Resources\DefaultAdjustBundle\*.json    │
│   │  draft_store(718) / vesdk::ccmodel(784)                             │
│   ▼                                          │                          │
│ CCEffectClip / CCFilter 链（每 clip: 裁剪/变换/滤镜/调色/贴纸/转场/抠像）│
│   │  calcPreviewMd5() ← 缓存键                                          │
└───┼─────────────────────────────────────────────────────────────────────┘
    ▼
┌── 帧调度 (lvve::PlayerWin / lyra 服务总线 / SwingManager) ───────────────┐
│ TESwingManager ─► AMGNodeGraphManager ─► AMGJobGraph  (逐帧 DAG)        │
│ matin/job_scheduler  · TEDispatcherTask · TETaskQueue                   │
│ TEPreloadManagerRuntime / TEDecoderScheduling / TEDropFrameStrategy     │
│   ● 缓冲：TEGlobalBufferCacheManager / TEPreloadTask / TEDemuxCachePool │
│   ● 预渲染：SegmentPreRenderCacheManager (MD5 + dirty + 宽高/模式)      │
│            TESegmentPrerender{Scheduler,Control,Listener}               │
│            TEPreRenderManager→TEPreRenderTask→TEPreRenderParser         │
│            TEParallelCompileManager(分片并行) · TEAlgorithmCacheHelper  │
└───┬─────────────────────────────────────────────────────────────────────┘
    ▼  (每 frame: clip → source time → packet)
┌── 解封装/解码 (FFmpeg + 硬件) ───────────────────────────────────────────┐
│ TEDemuxBin/TEDemuxUnit → TEDecodeBin2 → TEDecodeReaderUnit3             │
│   → TEDecodeTeeUnit2 (一帧多消费者: 显示/算法/编码)                     │
│ 后端: DXVA2 | D3D11VA | D3D12 | QSV | CUVID/NVDEC | ByteVC1_dec | 软解   │
│ 输出: TED3D11VideoFrame (NV12/P010 在 D3D11 纹理) | CPU AVFrame         │
│   ● 缓存: TEDecoderFrameCachePool / TECacheManager2 / TEDecoderReuse... │
└───┬─────────────────────────────────────────────────────────────────────┘
    ▼  (D3D11 texture → GL 纹理：EGL image 共享，零拷贝)
┌── 纹理/预处理 (颜色与几何) ─────────────────────────────────────────────┐
│ TED3D11GLInterop / TEDXGLInterop / TEGPUResourceAngleD3D / AngleInterop │
│ TEGPUPreProcessBin: TETransPBOBufferUnit · TEFrameFormatConvertUnit      │
│                     TEGPUCropUnit · TETransformUnit2                     │
│ NV12→RGBA: TECoreGLNV12ToRgbaRenderer (uScaleAndOffset + mat4 矩阵)      │
│            / TED3D11VideoProcessor (D3D11 VP) / TEIntelVPP               │
│ HDR: SDR2PQ / PQ2HLG / HLG2SDR … (uPeekNits, uncharted2, pqEETF)        │
│   ● 缓存: TECoreFrameBufferCache / TECoreGLProgramCache / TERLPipeline  │
└───┬─────────────────────────────────────────────────────────────────────┘
    ▼  RGBA8 (all effects in RGB)
┌── 特效链 (AmazingEngine/AGFX，GLES2/3.1 on ANGLE→D3D11) ────────────────┐
│ TESwingProcessUnit → RenderChainManager → EffectSceneManager            │
│   每个 .scene = 多相机→多 .rt 的微渲染图（Entity.layer+visibleMask）    │
│   材料 pass: clear→curves(bake 1024×1 LUT)→blit→hsl/curves/wheel→      │
│             adjustColor(合并8算子)→LUT3D(17³)→sharpen→vignetting→       │
│             chromakey→dilate/erode→gaussian X/Y→particle               │
│   节点: AMGFeatureNode · TERenderPass · blend 用 MixMode/*.frag         │
│   ● 缓存: RenderCacheCap / RenderCache.cpp / AMGCache.inl.h             │
│           TESwingEffectPreloadManager(V2) / TEPreSeekEffectResourceManger│
└───┬─────────────────────────────────────────────────────────────────────┘
    ▼  (每轨一段一块 RT，按 renderOrder 合并)
┌── 合成/输出 ─────────────────────────────────────────────────────────────┐
│ TEVideoBlendEffect (混合模式: 预乘/直通) · TEMattingBlendEffectPCV2      │
│ AMGSwingBaseBlender · SwingAlphaStateContoller · TEGPUSyncObject        │
│ CompileBin / TECompileTeeBin / VideoOutputBin                           │
│   ● 分支: PreviewGraph(显示) | CompileGraph(写盘) | GetFrameGraph(抽帧) │
└───┬─────────────────────────────────────────────────────────────────────┘
    ▼  RGBA8 帧
┌── 编码 ──────────────────────────────────────────────────────────────────┐
│ RGBA→NV12: TECoreD3D11RGB2NV12Renderer / TECoreGLRgbaToNv12Renderer      │
│             TED3D11Postprocessing::RenderNV12                           │
│ TEEncodeWriteUnit → h264/hevc/{nvenc, qsv(oneVPL), amf, mf} | libx264/  │
│                     libx265 | TESVTAV1Encoder(SVT-AV1) | mjpeg_qsv      │
│ 音频: TEAudioEncodeUnit (aac/mp3) + TEAudioMixer/TEAudioResample        │
└───┬─────────────────────────────────────────────────────────────────────┘
    ▼
┌── 封装/落盘 ─────────────────────────────────────────────────────────────┐
│ TEMuxBin → TEMCCFMuxWriter (自有 MCCF) │ TEFFMpegAVStreamMuxer (mp4/mkv) │
│ TEMCCFMediaWriter / TEInterleaveMediaWriterEx / MediaWriterCreator      │
│ TEFFmpegIOCryptor / TEMCCFIOCryptor (加密 I/O) · 代理缓存 TEProxyCache   │
└─────────────────────────────────────────────────────────────────────────┘
```

### 5.1 缓存策略（能否从符号名看出"预渲染缓存"——能，而且很具体）

【实测】`videoeditor.dll` 导出 `lvve::SegmentPreRenderCacheManager`（单例），配套方法：
```
getInstance()                     // ?getInstance@SegmentPreRenderCacheManager@lvve@@SAAEAV12@XZ
cacluMd5(CalcuMd5Info) -> (string, SegmentPreRenderCompileMode)
checkSegmentDirty(segment, a, b)  // 脏检查
decideRenderMode(int,int,bool,bool) -> SegmentPreRenderCompileMode
getCacheFileCompileWidth/Height() / getCacheFileCompileMode() / getCacheFileSrc/Compile*
getCacheFileBakedCategories() -> vector<SegmentPrerenderEffectCategory>
getPreRenderOutputPath(…, …, …)   / getPreRenderMappingFilePath / getPreRenderFaceInfoFilePath
addCacheFile(CacheFileParams) / hasCacheFile / findCacheSameMd5 / removeCacheEntry
isDamagedSegment / recordDamagedSegment / registerSegmentChange / cleanupCacheForSegmentUnLock
```
→ **预渲染缓存的键 = 段落内容 MD5 + 编译宽高 + 编译模式 + 源分辨率 + 影响类别集合（adjust/filter/chroma/matting/videoEffect/videoMask/videoRound/beauty）**；缓存文件按"名字+MD5"命名（`extractNameAndMd5FromFile`），并有损坏段记录与解锁清理。AB 开关按类别细分：`getEnableSegmentPrerender{Adjust,Chroma,Filter,Matting,VideoEffect,VideoMask,VideoRound,ExportSizeOpt,HighComplexity}` + `getSegmentPrerenderLightweightFilterWhitelist` + `getMaxSegmentPrerenderCompileDuration` + `getOptSegmentPrerenderBitrate`【实测】。

其他缓冲层（各自独立，按层命名）：
| 层 | 实体 | 作用 |
|---|---|---|
| 解封装 | `TEDemuxCachePool` | packet 级回退缓存（seek 用） |
| 解码帧 | `TEDecoderFrameCachePool`、`TECacheManager2` | 解码帧池 + 复用评估 |
| 预加载 | `TEPreloadManagerRuntime/First`、`TEPreloadTask`、`TEGlobalPreloadDispatch`、`TEPreSeekEffectResourceManger` | 播放前后台预取 |
| 全局 GL 缓冲 | `TEGlobalBufferCacheManager`、`TEGlobalRenderResource` | 跨图共享的 VBO/FBO/纹理 |
| 渲染目标 | `TECoreFrameBufferCache`、`TERLFrameBuffer`、`TELutTextureManager` | FBO/LUT 纹理复用 |
| 程序/管线 | `TECoreGLProgramCache`、`TERLPipelineCache`、`TEShaderBinaryCompileServiceImpl` | shader 程序缓存（含多进程编译二进制） |
| 特效实例 | `TESwingEffectPreloadManager(V2)`、`TESwingEffectManagerPool(V2)` | 特效实例池 |
| 算法结果 | `TEAlgorithmCacheHelper`、`TEAlgResultLoaderManager`、`bach_cache_manager`、`video_decode_cache_manager` | 抠像/跟踪结果落盘复用 |
| 代理/网络 | `TEProxyCache`、`TENetClipCacheManager`、`TESegmentMem` | 代理文件、在线素材分片 |
| 图像纹理 | `TEImageTextureCache`、`CCTextureManager`、`TEDX11TextureManager` | 贴图缓存 |

### 5.2 一句话机制总结

**剪映的导出 = 用 FFmpeg 解出硬件帧 → 借 ANGLE/EGL 把 D3D11 的 NV12 纹理零拷贝变成 GLES 纹理并转 RGBA8 → 在一条由 `.scene/.material/.xshader` 描述的 GPU 微渲染图里逐 pass 跑特效（曲线/3D LUT/融合调节/抠像/形态学/混合模式全在 shader 里，参数由 JSON+Lua+材质属性表注入）→ 每轨段渲到 RT 再按 renderOrder 混合 → 转回 NV12 交给 NVENC/QSV/AMF/MF/SVT-AV1 编码 → 装进 MCCF 或 FFmpeg 容器；整段可被 `SegmentPreRenderCacheManager` 以 MD5 为键预渲染成缓存文件，避免重复算。**

---

## 6. 交付物内的证据索引

| 结论 | 落在哪 |
|---|---|
| 容器/对象/字段格式 | `ASSET-FORMAT.md` §1，`_tools\parse_serial.py verify`（939/939） |
| YAML↔二进制同构 | `samples\*_vs_*`，`ASSET-FORMAT.md` §1.4 |
| 曲线烘焙成 1024×1 LUT | `samples\rt_LUTR_1024x1.bin.rt` + `frag_curve_lut_bake.gles2.frag` + `rt_gaussianBlurMid.yaml.rt`（同结构对照） |
| 滑杆→uniform 三段链 | `samples\slider_ImageBusinessSlider_brightness.json` + `lua_ImageBusinessSlider_brightness.lua` + `frag_brightness.frag` |
| 合并调色 8 算子 | `samples\frag_combine_colorAdjust.frag` |
| 抠像三判据 + matte 写 RGB | `samples\frag_chromakey.frag` |
| 混合模式 alpha 协商 | `samples\frag_blendmode_softlight.frag` |
| FFmpeg 构建/编解码能力 | `_tools\out\avcodec-61_dll.strings.txt` 第 69274 行 |
| 模块清单（源路径） | `_tools\out\cccreator_dll.strings.txt` 中 `C:\79014\CCCreator\` 共 1130 条 |
| NV12↔RGBA 转换数学 + EGL 外部纹理 | `_tools\out\cccreator_dll.strings.txt` 行 306165/308404/308405/306939 |
| PQ/HLG/HDR 全链路 | 同上 行 308392–308413（SDR2PQ/PQ2HLG/HLG2SDR…） |
| 预渲染缓存 API | `_tools\out\videoeditor_dll.exports.txt`（`SegmentPreRenderCacheManager` 全方法） |
| 算法图 + 本地模型 | `samples\algograph_SceneEditDetection.json`、`algograph_lvop_intelligent_crop.json`、`Resources\models` 实测清单 |

### 未解 / 未做
1. 无反编译器，**没有 C 伪代码**；所有"函数内部怎么实现"的结论止步于类名/方法名/字符串/schema，未到指令级。
2. `SegmentPreRenderCacheManager` 的缓存文件**实际格式**未取（草稿目录按要求未碰，且缓存路径来自草稿配置）。
3. `.xshader` 二进制里 `renderState` 的完整枚举值未穷举（只解到 0/1/3/4 等少量取值）。