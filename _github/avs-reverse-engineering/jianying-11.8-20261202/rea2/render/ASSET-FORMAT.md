# 剪映专业版 11.6.0.14552 渲染资产格式规范（ASSET-FORMAT）

> 只读分析产物。所有结论标注来源：
> **【实测】** = 本机文件解码/校验得出；**【文档】** = 二进制里内嵌的 schema 名/源文件名/字符串自证；**【推断】** = 由结构一致性推出、未取到直接证据。
>
> 证据目录：`Resources\`（只读）。解析脚本：`_tools\parse_serial.py`、`_tools\tlv.py`、`_tools\matprops.py`、`_tools\classify_assets.py`。
> 样本副本：`samples\`。

---

## 0. 一句话结论

剪映的特效/调色包不是"数据文件 + 一个已知格式"，而是**把一个小型 3D 引擎（AmazingEngine / AGFX）的场景序列化下来**：
`.scene`(实体图) → `.material`(材质=uniform 表+贴图槽) → `.xshader`(pass/渲染状态+shader 源路径) → `.frag/.vert`(GLSL) → `.rt`(渲染目标) → `.mesh`(几何)，
外挂 `.lua` 做**参数搬运**、`*.json` 做**业务参数声明**。参数（滑杆）→ uniform 的整条链在包里是显式可见的（见 §6）。

---

## 1. 容器格式（9 种扩展名共用）

### 1.1 二进制容器 `%SerializedFormat%@`

【实测】全安装目录 939 个文件（`.material/.xshader/.scene/.mesh/.rt` 全部 + 部分 `.config`）使用同一容器：

```
offset  size  内容
0x00    20    ASCII 魔数 "%SerializedFormat%@" + '\n'      (0x25 53 65 72 ... 40 0a)
0x14     4    u32 version        （样本中恒为 2）
0x18     4    u32 objectCount
0x1C    36    保留区（全 0）
0x40     -    objectCount × { u32 id, u32 typeMark, u32 payloadLen, payload[payloadLen] }
末尾          payload 之后可能再跟 4 字节（实测 939/939 文件按"目录+载荷连续"完全铺满，无残留）
```

验证方法：`python _tools\parse_serial.py verify <Resources>` → `total serialized files: 939, directory layout verified: 939`【实测】

### 1.2 对象载荷 = 带字段表的记录

```
payload := u32 typeMark   // 与目录里的 typeMark 相同，重复一次
           u32 schemaVer  // 样本中恒为 2
           u32 fieldCount
           fieldCount × field          // 必须精确铺满 payloadLen
field   := u32 fieldMark   // 字段名/槽位的 32 位哈希
           u32 valueLen
           value[valueLen]     // 带类型的变体，见 §1.3
```

【实测】510 字节的 `rt\LUTR.rt`、863 字节的 `material\entity.material` 用该文法逐字段铺满到文件末尾（`_tools\tlv.py` 输出 `consumed == len`）。

**typeMark / fieldMark 是 32 位字符串哈希**（不是索引）。同一个类在不同包里 typeMark 恒定，例如：
| typeMark | 语义 | 依据 |
|---|---|---|
| `0xcc4bb974` | Material | 与 YAML `--- !Material` 一一对应的二进制版【实测+文档】 |
| `0x6c423c36` | ScreenRenderTexture (.rt) | 同上，YAML 类名 `ScreenRenderTexture`【实测+文档】 |
| `0x7c890592` | Mesh | 同上【实测+文档】 |
| `0x42f187f4` | XShader | material 里引用 xshader 时携带的期望类型【实测】 |
| `0xcb05c9c3` | PropertySheet | 嵌套在 Material 里，YAML `__class: PropertySheet`【实测+文档】 |
| `0x0b880763` | materialProperty（单条 uniform 记录） | 见 §3.3【实测】 |
| `0x0e14f7b3` | Scene（`main.scene` 根对象） | 【实测】 |
| `0x9405bd61` | Entity（场景实体） | 【实测】 |

> 哈希函数未取到（无 Ghidra/IDA），因此字段名只能靠"同位置比对 + YAML 孪生文件"反推。【推断】字段名哈希与 typeMark 同族，来自 `LuaRTTI.MarkGen.lua` 生成的常量表（每个包里都有这个（常为 0 字节的）标记生成脚本，是强旁证）。

### 1.3 值编码（field value 的变体）

【实测】以下标记在 payload 内部作为"类型标签"出现：

| value 起始标记 | 结构 | 例子 |
|---|---|---|
| `d1 ee 9b dc` | `u32 0` + `u32 strLen` + UTF-8 字节 | `dc9beed1 00000000 0e000000 "entity_material"` |
| `0e fe 85 7c` | `u32 0x24` + 16 字节 GUID（= 两个 u64 a/b，与 YAML `guid: {a,b}` 同构） | `0efe857c 24000000 2bf88216...` |
| `3a 43 66 0d` | `u32 3` + u32 值 + u32 0 —— 整数/枚举 | rt 里 width=1024 就是这条 |
| `71 27 83 7c` | `u32 4` + u32 值 —— 布尔 | `enableMipmap=false` |
| `45 4a d5 0f` | `u32 len` + `u32 count` + count × { `u32 typeMark, u32 ver, 字符串资源路径` } —— **资源引用列表** | `xshader/curveLutR.xshader` |

资源引用统一是**包内相对路径**（`xshader/…`、`material/…`、`mesh/…`、`rt/…`、`lua/…`、`shaders/<name>-<hash>/gles2/<hash>.frag`、`effects/…`）。

### 1.4 同一套 schema 的两种编码：YAML 与二进制

【实测】同一批资产在安装目录里以两种形态共存：

* **YAML 1.1 文本**：首行 `%YAML 1.1`，第二行 `--- !ClassName &localId`，字段名可读，`{localId: N}` 表示对象引用、`path:` 表示资源引用。
* **二进制**：上面 §1.1/§1.2 的紧凑形式，字段名换成哈希。

统计【实测】：`.material` 232 二进制 / 25 YAML；`.xshader` 165 二进制 / 25 YAML；`.scene` 68 二进制 / 10 YAML；`.mesh` 93/5；`.rt` 225/24；`.frag` 179 文本；`.vert` 204 中 130 以 `precision` 开头（纯 GLSL 文本）。
→ **二进制是发布态，YAML 是早期/调试态**；两者 schema 完全对应，所以可以用 YAML 版本给二进制版本"当字典"。【推断】

---

## 2. `.scene` —— 实体图（谁引用谁）

### 2.1 YAML 形态（`samples\scene_areaLocked.yaml.main.scene`，369 行）

```yaml
%YAML 1.1
--- !Scene &1
name: Sticker_empty
guid: {a: 2400331230248832438, b: 8990040991514886297}
editSceneGuid: {a: 0, b: 0}
calibrateVer: V4
entities:
  - __class: Entity
    name: Gaussian_Blur_Root
    guid: {a: 18249552100741886008, b: 2982864773546162}
    scene: {localId: 1}
    selfvisible: false
    components:
      - {localId: 4}
      - __class: ScriptComponent
        path: effects/GaussianBlur/lua/GaussianBlurLayerScript.lua
        properties:
          __class: Map
          Blurred_Direction: Horizontal and Vertical
          Intensity: 128
          __scriptfile: effects/GaussianBlur/lua/GaussianBlurLayerScript.lua
          __scriptname: lua::GaussianBlurLayerScript
        className: GaussianBlurLayerScript
    layer: 0
  - __class: Entity
    name: Camera
    components:
      - {localId: 9}
      - __class: Camera
        layerVisibleMask: {__class: DynamicBitset, numBits: 64, values: [4, 0]}
        renderOrder: 3
        type:   {__class: CameraType, value: ORTHO}
        clearColor: {r: 0, g: 0, b: 0, a: 0}
        clearType:  {__class: CameraClearType, value: COLOR}
        viewport: {x: 0, y: 0, w: 1, h: 1}
        fovy: 60
        orthoScale: 1
        zNear: 0.1
        zFar: 1000
        renderTexture: {localId: 1, path: rt/outputTex.rt}   # ★ 相机输出到 RT
        isRootCamera: false
    layer: 1
```

字段语义【实测+文档】：

| 字段 | 语义 |
|---|---|
| `entities[].layer` + `Camera.layerVisibleMask(DynamicBitset 64bit)` | **合成分离机制**：实体进 layer，相机只渲染自己看见的 layer 集合。一个特效 = 若干"相机→RT"的渲染节点，而不是单趟全屏 pass。 |
| `Camera.type: ORTHO` / `viewport{x,y,w,h}` / `clearType` / `renderOrder` | 正交相机把全屏 quad 铺到视口；`renderOrder` 决定渲染顺序（数值大者后画）。 |
| `Camera.renderTexture.path` | 该相机的输出 RT；`rt/outputTex.rt` 是包的最终输出。 |
| `components[]` | 组件表：`{localId: N}` 引用共享组件（Camera/MeshRenderer），或内联定义（`ScriptComponent`）。 |
| `ScriptComponent.path/className/properties` | Lua 脚本 + 初始属性；脚本里通过 `findEntityBy("名字")` 拿实体，再 `getComponent("MeshRenderer").material` 拿材质。 |

### 2.2 二进制形态（`samples\scene_curves.bin.main.scene`，8485 B）

【实测】`_tools\dump_serial.py` 解出的对象表就是上面结构的等价物：
`Scene` 根对象 → 10 个 Entity；实体名以字符串出现：`Sticker_empty.`、`Camera.`、`Camera_entity.`、`Camera_camera.`、`Camera_transform.`、`curveLUTY.`、`curveLUTR.`、`curveLUTG.`、`curveLUTB.`；
资源引用：`rt/LUTY.rt`、`rt/LUTR.rt`、`rt/LUTG.rt`、`rt/LUTB.rt`、`rt/outputTex.rt`、`material/curveLutY.material`、`mesh/quad.mesh`、`lua/SeekModeScript.lua`。

> 也就是说：**一个调色包在运行时的形态 = 一条"曲线烘焙 pass ×4 + 一次合成 pass"的微型渲染图**，其中 4 个 `curveLUT*` 实体各自带相机写进各自 1024×1 的 RT。

---

## 3. `.material` —— uniform 表（参数落地处）

### 3.1 YAML 形态（`samples\material_filter_brightness_v1.yaml.material`）

```yaml
%YAML 1.1
--- !Material &1
name: filter_material
guid: {a: 2613692474543781901, b: 11253010504502475687}
xshader: {localId: 1, path: xshader/filter.xshader}
properties:
  __class: PropertySheet
  name: filter_propertySheet
  guid: {a: 13638241113485309418, b: 6258528014182713534}
  floatmap:  {__class: Map, intensity: 1}
  vec4map / vec3map / vec2map / mat4map: {__class: Map}
  texmap:
    __class: Map
    inputImageTexture:  {localId: 1, path: share://input.texture}   # ★ 引擎注入的上游画面
    inputImageTexture2: {localId: 1, path: image/brightness_min.png}
    inputImageTexture3: {localId: 1, path: image/brightness_max.png}
  intmap: {__class: Map}
renderQueue: 1
enabledMacros: {__class: Map}
mshaderPath: ""
```

**这张表就是 shader uniform 的唯一来源**，按类型分 8 张 map：`floatmap / vec2map / vec3map / vec4map / mat4map / texmap / intmap`（+ `enabledMacros`）。
`share://input.texture` 是引擎保留的**上游纹理槽**——解码/上一个 pass 的画面由引擎塞进来，而不是文件里。

### 3.2 二进制形态（`samples\material_entity_curves.bin.material`，863 B）

【实测】`_tools\tlv.py` 逐字段解出（7 个字段）：

```
OBJ mark=cc4bb974 ver=2 fields=7
  [0] mark=7c9b0c46 len=26   name          = "entity_material"
  [1] mark=7c978a2e len=24   guid          = {a,b} 16B
  [2] mark=2cde3434 len=50   xshader 引用  = 1 × { typeMark=42f187f4(ver2), "xshader/curveLutR.xshader" }
  [3] mark=eba6eb32 len=579  properties    = OBJ{cb05c9c3 PropertySheet v2}[ ... ]
  [4] mark=acaf2d4a len=16   renderState/flag（枚举）
  [5] mark=01219415 len=12   renderQueue 等
  [6] mark=61b6eeb6 len=12   杂项
```

`[3]` 展开（PropertySheet）：
```
name = "enity_propertySheet"
guid = {..}
21891c59 = { tag=0b880763, recLen=35, type=4(float), nameLen=10, "intensityY" }
71ce8015 / 71cdf3b4 / 71cd6753 / b4e15b59 = 4 个 float 值（对应 intensityR/G/B/Y 之类）
1ddcc2b4 = { tag=0b880763, recLen=?, type=5(tex), nameLen=4, "lutB" }
04d4aece = ...
```

**单条属性记录格式**（`_tools\matprops.py` 提取，实测 3 个包交叉验证）：
```
63 07 88 0b | u32 recLen | u32 typeValue | u16 nameLen | name[nameLen] | value…
typeValue 观测值: 1=sampler, 4=float, 5=sampler(纹理槽), 19=float(色轮通道)
```

实测提取到的 uniform 名单（与 .frag 里的 `uniform` 名字**逐字一致**，这是"参数从哪来"的决定性证据）：

| 包 | 提取到的属性 |
|---|---|
| `Curves\Curves\material\entity.material` | `intensityY`(float)、`lutB`(tex)；资源引用 `xshader/entity.xshader`、`rt/LUT{R,G,B,Y}.rt` |
| `DefaultAdjustBundle\brightness_v2\...\brightness.material` | `u_inputTexture`(sampler)、`AE_SpotLightNum`(float) |
| `PrimaryWheel\primary_wheel_v0\Wheel\material\entity.material` | `GainR`(float, type19)、`inputImageTexture`(sampler) |

---

## 4. `.xshader` —— pass / 渲染状态 / shader 变体

### 4.1 YAML 形态（`samples\xshader_GaussianBlurX.yaml.xshader`，全文 75 行）

```yaml
%YAML 1.1
--- !XShader &1
name: GaussianBlurX/xshader
guid: {a: 18033163686288743932, b: 12418114745659825805}
renderQueue: 2000
passes:
  - __class: Pass
    shaders:
      __class: Map
      gles2:                       # ★ 平台 = key（gles2 / gles30 / gles31 / metal）
        - {localId: 2}             #   vertex
        - {localId: 3}             #   fragment
    angleBinaryPrograms:           # ★ ANGLE 预编译二进制程序缓存槽
      __class: Map
    semantics:                     # ★ 顶点语义 → 属性名绑定
      __class: Map
      position:  {__class: VertexAttribType, value: POSITION}
      texcoord0: {__class: VertexAttribType, value: TEXCOORD0}
    clearColor: {r: 0.5, g: 0.5, b: 0.5, a: 1}
    clearDepth: 1
    clearType: {__class: CameraClearType, value: DONT}
    renderState:
      __class: RenderState
      depthstencil:
        __class: DepthStencilState
        depthTestEnable: false
        depthCompareOp: {__class: CompareOp, value: LESS}
        depthWriteEnable: false
        stencilTestEnable: false
    useFBOTexture: false
    useCameraRT: false
    useFBOFetch: false
    isFullScreenShading: false
    macrosMap: {__class: Map}
    preprocess: false
    passType: {__class: PassType, value: NORMAL}
    lightMode: {__class: LightMode, value: NONE}
--- !Shader &2
type: {__class: ShaderType, value: VERTEX}
sourcePath: effects/GaussianBlur/MatAndShader/GaussianBlur.vert
--- !Shader &3
type: {__class: ShaderType, value: FRAGMENT}
sourcePath: effects/GaussianBlur/MatAndShader/GaussianBlur.frag
macros:
  - GLOWSAMPLE          # ★ 宏 = shader 变体开关
```

### 4.2 二进制形态（`samples\xshader_entity_curves.bin.xshader`，3085 B）

【实测】字符串表里可见：
* 平台键：`metal`、`gles2`
* 变体键：`glsl20`、`glsl30`、`glsl31`、`glsl32`
* 顶点属性：`attUV`、`attPosition`
* 6 条 shader 源路径：`shaders/entity-0-3c14/gles2/18ea.vert` / `.frag`、`.../metal/18ea.vert` / `.frag`（gles2 与 metal 各一对，metel 版另有一份宏展开变体）

→ **`.xshader` = "pass 描述 + 平台/宏变体选择表 + shader 源路径"**；shader 源文件放在 `shaders/<feature>-<id>/{gles2,metal}/<hash>.{vert,frag}`。
【文档】`angleBinaryPrograms` 字段名直接坐实了 Windows 上用 **ANGLE** 跑 GLES（见 RENDER-PIPELINE §3）。

---

## 5. `.rt` / `.mesh` / `.frag` `.vert`

### 5.1 `.rt` = 渲染目标声明（YAML 全文，`samples\rt_gaussianBlurMid.yaml.rt`）

```yaml
%YAML 1.1
--- !ScreenRenderTexture &1
name: RTFilterOut
guid: {a: 5999622422403234907, b: 16912839645632626073}
width: 72
height: 72
depth: 1
internalFormat: {__class: InternalFormat, value: RGBA8}
dataType:       {__class: DataType, value: U8norm}
builtinType:    {__class: BuiltInTextureType, value: NORAML}
enableMipmap: false
filterMin: {__class: FilterMode, value: LINEAR}
filterMag: {__class: FilterMode, value: LINEAR}
filterMipmap: {__class: FilterMipmapMode, value: NONE}
wrapModeS/T/R: {__class: WrapMode, value: CLAMP}
maxAnisotropy: 1
attachment: {__class: RenderTextureAttachment, value: DEPTH24}
massMode:   {__class: MSAAMode, value: NONE}
shared: true
colorFormat: {__class: PixelFormat, value: RGBA8Unorm}
pecentX: 0.1     # 相对屏幕宽度的比例（用于"跟随输出分辨率"的 RT）
pecentY: 0.1
```

二进制版【实测】20 个字段，值与上表逐项对应：
`name("alpha") / guid / width / height / depth / internalFormat=43 / dataType / builtinType / enableMipmap / filterMin / filterMag / filterMipmap / wrapModeS,T,R / maxAnisotropy / attachment / massMode / shared / colorFormat=43`。
**`internalFormat` 与 `colorFormat` 的枚举值 43 = RGBA8/RGBA8Unorm**（两处一致，可交叉验证）。

**关键实例**：`Curves\Curves\rt\LUTR.rt` 解出 `width=1024, height=1, depth=1`【实测】——调色曲线被打成 **1024×1 的 RGBA8 查找表**，shader 用 `texture2D(lut, vec2(src,0.5))` 采样（见 `frag_curve_apply_v1.frag` 第 43 行）。这与 shader 代码完全吻合，不是猜测。

### 5.2 `.mesh` —— 顶点流

【实测】`samples\mesh_quad_20v.bin.mesh`（1002 B）object mark `0x7c890592`，10 个字段：
* `name` 字符串，`guid`
* 字段 `8952c5a4` len=32：4 个 `0x7f7fffff`(FLT_MAX) —— **未使用的 AABB**
* 字段 `d31fda6a` len=92：`tag=0xcf7a586e, u32 0x18, u32 20 (顶点数), 然后 float3 × 20`，前十来个是 `(-1,-1,0) (-1,-1,0) …` —— **POSITION，20 顶点**
* 字段 `e167a5fc` len=364 / `bd8ba9b4` len=253：`tag=0xd7d69b78, u32 2 (2 条流), 每条 {tag=0x904eef68, u32 2/9, …}` —— **属性流 + 索引缓冲**
* 尾部 `252dc9c3` bool

→ 全屏后处理用的就是一个 20 顶点、带 UV 的细分 quad（不是屏幕三角形）。YAML 版 `mesh_Quad.yaml.mesh` 同构。

### 5.3 `.frag` / `.vert` —— 纯 GLSL 文本

【实测】179 个 frag / 204 个 vert 中绝大多数是可直接编译的 GLES2/GLES3 源码，入口固定：
```glsl
precision highp float;
varying highp vec2 uv0;
uniform sampler2D u_inputTexture;
void main(){ … gl_FragColor = …; }
```
顶点着色器极简（`attPosition`+`attUV` → `gl_Position`，见 `vert_curve_lut_bake.gles2.vert` 全文 11 行）。
`metal/` 目录下是同一算法的 Metal 版（体积 3–5 倍，带 `#include <metal_stdlib>` 风格），说明同一套特效跨 Windows/macOS 共用声明。

---

## 6. `DefaultAdjustBundle` 与"调色参数如何映射"

### 6.1 组织方式【实测】

`Resources\DefaultAdjustBundle\` 1472 文件 = **41 个独立"调节项包" + 3 个合并包**：

| 子目录 | 文件数 | 说明 |
|---|---|---|
| `FC\` | 422 | 新版合并调节（Full Color）：`AmazingFeature_adjustColor/blend/blit/clamp/clear/colorCorrection/colorMigration/curves/hsl/hsl_curves/logWheel/primaryWheel/particle/sharpen/smartColorAdjustment/vignetting` 各一套 |
| `merge_all_adjust_color\` | 348 | "一键调色"合并链（同样的 feature 集合，串成一条链） |
| `clear\` | 68 | 去雾/通透 |
| 单参数包 | 11–43 | `brightness(_v1,_v2) contrast(_v1,_v2,_v3) saturation(_v1) temperature(_tone_v2,_tone_v3) highlight shadow shadow_v1 shadow_highlight_v2_gles2/_gles3 shadow_highlight_v3_gles3 hsl(_v1) tone(_v1) fade black_white light_sensation sharpen(_v1) vignetting(_v1) particle(_v1,_v2) combine_adjust FC ...` |

每个包的固定骨架【实测】：

```
<包>/
  config.json                     # 包级配置：effect.Link[path,type,zorder]、alphaState、version
  algorithmConfig.json            # "算法图"：nodes[{name,type,config.keyMaps{int/float/string/pathParam}}] + links
  AmazingFeature/
    content.json                  # {ae_tool:"AmazingEditor", tag:"AMG_<19位>", version:"1.0"}
    LuaRTTI.MarkGen.lua           # 0 字节或哈希常量生成脚本
    main.scene                    # 实体图
    scene.config / sticker.config # 场景/贴纸挂载配置
    lua/SeekModeScript.lua        # 逐帧 seek 脚本（绑 uniform）
    lua/ImageBusinessSlider.lua   # ★ 业务滑杆 → 材质属性的映射
    ImageBusinessSlider.json      # ★ 滑杆声明（范围、绑到哪个材质的哪个属性）
    material/*.material
    mesh/*.mesh
    rt/*.rt
    xshader/*.xshader
    [shaders/<feature>-<id>/{gles2,metal}/*.{vert,frag}]   # 新式包才有
```

### 6.2 滑杆 → uniform 的真实链路（以"亮度"为例，全部原文照抄）

**第 1 步 声明**：`brightness_v2\AmazingFeature\ImageBusinessSlider.json`
```json
{ "ImageBusinessSlider": { "LV": { "filter": {
    "materialValue": { "13709558817586901710,7827833601312119469": {
        "light": { "entityName": "Pass1", "maxValue": 1.0, "minValue": -1.0 } } },
    "sliderIntensity": 50.0 } }, "retouch": null } }
```
→ 滑杆值域 `[-1,1]`，落到 **实体 `Pass1`** 的材质属性 **`light`**；`"1370…,7827…"` 是材质/GUID 键。

**第 2 步 搬运**：`brightness_v2\AmazingFeature\lua\ImageBusinessSlider.lua`
```lua
local function remap(x, a, b) return x * (b - a) + a end
function ImageBusinessSlider:onStart(sys)
    self.Pass1Material0 = sys.scene:findEntityBy("Pass1"):getComponent("Renderer").material
end
function ImageBusinessSlider:onEvent(sys, event)
    if event.type == Amaz.AppEventType.SetEffectIntensity then
        if event.args:get(0) == "intensity" then
            local intensity = event.args:get(1)*0.5+0.5        -- UI 0..1 先线性压到 0.5..1
            if intensity > 0.5 then
                if intensity < 0.85 then intensity = intensity*0.3  + 0.35
                else                     intensity = intensity*0.6333 + 0.0667 end
            end
            self.Pass1Material0["light"] = remap(intensity, -1, 1)   -- 分段线性 → [-1,1]
        end
    end
end
```
→ **UI 滑杆 0..100 → 事件参数 0..1 → 两段折线（0.65 折点）→ 材质属性 `light` ∈ [-1,1]**。折线的存在说明剪映把"视觉线性"做了预补偿，参数不是直接透传。

**第 3 步 消费**：`shaders/brightness.frag`（全文 24 行）
```glsl
uniform float u_brightnessParam;
void main(){
  vec4 color = texture2D(u_inputTexture, uv0);
  float p;
  if (u_brightnessParam > 0.) p = 1.0 + u_brightnessParam * 5.0;
  else { p = 1.0 / (1.0 - u_brightnessParam * 2.5); color.rgb -= -u_brightnessParam * 0.01; }
  color.rgb = 1. - pow(1. - color.rgb, vec3(p));   // y=pow(x,p) 绕 (0.5,0.5) 旋转 180°
  gl_FragColor = clamp(color, 0., 1.);
}
```
（材质里该 pass 的属性名对应到 uniform；`.material` 内 `AE_SpotLightNum` 与 `u_inputTexture` 实测存在，`u_brightnessParam` 由材质属性表按名注入【实测+推断】）

**对照：曲线（Curves）走的是另一条链**——`SeekModeScript.lua` 直接把控制点数组推给烘焙材质：
```lua
self.curveLUTY = ...findEntityBy("curveLUTY"):getComponent("MeshRenderer").material
self.curveLUTY:setVec2Vector("controlPoints", self.control_points_y)
self.curveLUTY:setInt("pointsNums", self.control_points_count_y)
...
elseif ("yPoints" == event.args:get(0)) then
    self.control_points_y = Amaz.Vec2Vector()
    for i = 0, event.args:get(1):size()/2 - 1 do
        self.control_points_y:pushBack(Amaz.Vector2f(event.args:get(1):get(i*2), event.args:get(1):get(i*2+1)))
    end
    self.curveLUTY:setVec2Vector("controlPoints", self.control_points_y)
```
→ 事件参数是**扁平 float 数组**（x0,y0,x1,y1,…），脚本重组成 `Vec2Vector` 推给 `controlPoints` uniform；`pointsNums = (n+2)/3` 说明**每 3 个 vec2 = 一段三次贝塞尔**。

---

## 7. 一键成片 / 智能裁切类"算法图"资产（与特效包同构）

【实测】`Resources\SceneEditDetection\config.json`、`lvop_intelligent_crop\algo\reframe_plugin.json`、`matting_config\*\algorithmConfig.json` 全部是同一套 `{version, mode:2, nodes[], links[]}` 图描述，节点类型是**引擎内置算子**：

```json
// SceneEditDetection/config.json（镜头切分）
{"name":"input_0","type":"blit","config":{"size":{"width":96,"height":96}}},
{"name":"input_1","type":"array_buffer_producer"},
{"name":"compress_shot_detect_0","type":"compress_shot_detect","config":{"keymaps":{
   "intParam":{"compress_shot_detect_sliding_window_size":7,"compress_shot_detect_img_feat_dims":128},
   "floatParam":{"compress_shot_detect_post_process_threshold":0.35},
   "stringParam":{"compress_shot_detect_backbone_model_name":"jy_compressShotDetectBackbone_new",
                  "compress_shot_detect_predhead_model_name":"jy_compressShotDetectPredHead_new"}}}}
// links: input_0→compress_shot_detect_0.0, input_1→compress_shot_detect_0.1
```
```json
// lvop_intelligent_crop/algo/reframe_plugin.json（智能裁切）
{"type":"blit","size":512x512}
{"type":"face","keyMaps":{"intParam":{"face_detect_mode":262144,"face_detect_ability":1},
                          "stringParam":{"face_base_model_key":"tt_fsnew_base_jianying"}}}
{"type":"nh_convert_to_tensor"}
{"type":"nh_inference","keyMaps":{"intParam":{"num_thread":2,"forward_type":0},
                                  "stringParam":{"model_name":"nodehub_image_saliency"}}}
{"type":"nh_style_transfer_post_process","keyMaps":{"floatParam":{"data_convert_alpha":255,"data_convert_beta":0}}}
{"type":"nh_image_transform"}
```

**节点类型清单（实测到的）**：`blit` / `texture_blit` / `array_buffer_producer` / `face` / `nh_convert_to_tensor` / `nh_inference` / `nh_style_transfer_post_process` / `nh_image_transform` / `compress_shot_detect`。
`intParam / floatParam / stringParam / pathParam` 四张 keyMap 是算子参数的唯一入口（与材质 `floatmap/texmap` 是同一设计语言）。

对应模型文件在本机 `Resources\models\`（120 文件 / 239 MB），命名与 stringParam 的 `model_name` 对应：
`jy_compressShotDetectBackbone_new_v1.0_size0.bytenn`、`jy_compressShotDetectPredHead_new_v1.0_size0.bytenn`、`tt_fsnew_base_v2.0_size0.model` …【实测】

---

## 8. 字段速查表

| 文件 | 根类型 | 关键字段 |
|---|---|---|
| `.scene` | `Scene` | `entities[Entity{name,guid,layer,components[]}]`，Camera 组件带 `renderTexture` |
| `.material` | `Material` | `name, guid, xshader{path}, properties{floatmap,vec2map,…,texmap,intmap}, renderQueue, enabledMacros, mshaderPath` |
| `.xshader` | `XShader` | `renderQueue, passes[Pass{shaders{gles2→[vert,frag]}, angleBinaryPrograms, semantics, renderState, macrosMap, useFBOTexture, isFullScreenShading}]` + `Shader{type,sourcePath,macros[]}` |
| `.rt` | `ScreenRenderTexture` | `width,height,depth,internalFormat,dataType,filterMin/Mag,wrapModeS/T/R,attachment,massMode,shared,colorFormat,pecentX/Y` |
| `.mesh` | `Mesh` | `name,guid,AABB,vertexCount,attribute streams,index buffer` |
| `.frag/.vert` | — | GLSL 文本，`uv0/attPosition/attUV` 约定 |
| `*.json`(包级) | — | `config.json{effect.Link[],alphaState}`、`algorithmConfig.json{nodes,links}`、`ImageBusinessSlider.json{materialValue,sliderIntensity}` |

---

## 9. 未解项（诚实标注）

1. **32 位字段名哈希的具体算法**未逆出（本机无 Ghidra/IDA/反编译器；时间盒内未穷举哈希族）。影响：二进制 `.scene/.material` 的字段名只能靠同位置+YAML 孪生反推，无法自动枚举全部字段名。
2. `.scene` 里的 `calibrateVer`（V4…V59 等）语义是"资产编辑器版本"【推断】，未取到枚举表。
3. `.mesh` 属性流的具体语义顺序（是否恒为 `TEXCOORD0, POSITION, NORMAL…`）只解出两条流，未穷举全部 98 个 mesh。