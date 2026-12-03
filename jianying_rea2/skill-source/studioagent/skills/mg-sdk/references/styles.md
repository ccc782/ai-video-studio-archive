# 15 种 MG 风格与实现建议

来源：[Vincentwei1021/mg-styles-15](https://github.com/Vincentwei1021/mg-styles-15)，固定版本 `49052d80bfaf9fa8412cc9710530e5e95a3b8d8c`，MIT。原始提示词、评审表和模板保存在 `upstream/`，许可证与文件哈希见同目录。这里接入的是风格指导，不附带原片、乐器采样、字体或原仓库的 Chrome/Blender 渲染器。

先挑一种主风格，只读对应提示词；上游固定输出规格、示例品牌与故事以当前任务需求替换，各路线均接入 MG SDK 的受控逐帧协议。

新建默认选择 HTML/CEF（index.html），可组合 DOM/CSS、SVG、Canvas 2D 和已部署的 WebGL/Three.js。先按用户需求及风格的关键技法选路，再写作者源码：
- 需要三维镜头、透视/遮挡、全息线框、玻璃折射、shader、Bloom/色差/CRT 等复杂后处理，或复用 HTML/SVG 工程时，优先 HTML/CEF；例如“太阳系行星运动 + 赛博 HUD”使用浏览器路线组合三维场景与二维界面。不能仅因 Canvas 模板易用就把这些效果改成二维近似。
- 明确只需 Canvas 2D 的几何、图表、手绘线条或无复杂后处理的像素动画，可选 Canvas 模块（scene.mjs），同样通过浏览器适配页在 CEF 中渲染；不使用 Bun Canvas。
- 既有作者工程沿用原入口，不因重新选风格或读取本索引自动迁移。所选路线缺少运行时或离线框架依赖时报告具体缺口，不静默降级或自行安装替代依赖；Blender/Cycles 等未部署能力不能视为 Chromium 已支持。

| 风格 | 阅读的原始提示词 | 实现建议 |
| --- | --- | --- |
| 扁平矢量 | [01-flat-vector](upstream/prompts/01-flat-vector.md) | SVG / Path2D / 几何图形，父子 transform，错峰与弹性，元素擦除转场 |
| 线条动画 | [02-line-art](upstream/prompts/02-line-art.md) | SVG 描边或 Canvas 分段路径控制描绘、圆头等宽线、连续首尾衔接 |
| 等轴 2.5D | [03-isometric](upstream/prompts/03-isometric.md) | 等轴坐标投影、三个明暗面、深度排序、整组平移 |
| 3D 渲染质感 | [04-3d-render](upstream/prompts/04-3d-render.md) | HTML/CEF + 已部署 WebGL/3D 框架；明确材质、景深与物理效果边界，离线光追需求不能用 2.5D 静默替代 |
| 逐帧手绘 / 线条沸腾 | [05-cel-boil](upstream/prompts/05-cel-boil.md) | 按两帧/三帧量化时间，预生成微差线稿，有限 smear 帧，缓存纸纹 |
| 拼贴剪贴 | [06-collage](upstream/prompts/06-collage.md) | 已授权图片剪影、白边、分部件旋转、定格时序与缓存半调纹理 |
| 液态流动 | [07-liquid](upstream/prompts/07-liquid.md) | 玻璃/胶体材质、SDF 融合和后处理优先 HTML/CEF + WebGL；简单平面液态形变可用 Canvas 2D |
| 形变动画 | [08-morph](upstream/prompts/08-morph.md) | 同点数同起点路径插值，中介圆/胶囊过渡，挤压拉伸 |
| 几何构成 / 包豪斯 | [09-bauhaus](upstream/prompts/09-bauhaus.md) | 网格、有限色板、锚点旋转、节拍驱动，保持机械运动而非弹性滥用 |
| Synthwave / VHS | [10-synthwave](upstream/prompts/10-synthwave.md) | HTML/CEF + WebGL/Three.js 透视场景、霓虹 Bloom、CRT/色差/扫描线后处理 |
| 弥散渐变 / 玻璃拟态 | [12-aurora-glass](upstream/prompts/12-aurora-glass.md) | 优先 HTML/CEF，CSS 处理布局/背景模糊，WebGL shader 处理玻璃折射和多层合成；核验目标运行时效果 |
| 综艺花字 | [18-hanazi](upstream/prompts/18-hanazi.md) | 已加载的中文字体、CSS/SVG 描边或 Canvas 多层绘字、逐字错峰、情绪符号、音效对齐 |
| 粗描边贴纸科普 | [19-paperclip](upstream/prompts/19-paperclip.md) | 照片白边、准确图表、大画布相机 transform、按解说 cue 展开信息 |
| 像素风 | [20-pixel](upstream/prompts/20-pixel.md) | 纯像素可用 CEF Canvas 2D；需要 CRT/屏幕畸变等后处理时使用 HTML/CEF + WebGL，保持整数坐标和有限色板 |
| 赛博 HUD / FUI | [22-hud](upstream/prompts/22-hud.md) | 优先 HTML/CEF：Canvas/SVG 绘制雷达、文字和锁定框，WebGL/Three.js 绘制三维全息并合成 Bloom/色差；数据不得冒充实测 |

通用质量维度：风格辨识度、创意、运动节奏、设计与排版、纹理完成度、声音同步、技术正确性。预览优先检查当前风格的关键特征；禁止为了追求自评分数无期限重复渲染。新增风格参考 [template.md](upstream/template.md)。
