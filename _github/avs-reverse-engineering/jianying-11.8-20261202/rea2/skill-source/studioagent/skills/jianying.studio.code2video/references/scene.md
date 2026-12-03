> 兼容说明：仅适用于 prepare 回执 source_contract=browser-v1 的旧 Studio 视频。新工程使用同源 mg-sdk 的 Canvas 模块作者合同，由宿主适配并在 CEF 中渲染。

# scene.mjs 的 Canvas 场景规范

仅当 studio-code-video prepare 返回 `source_type=scene`、`entry_file=scene.mjs` 时使用。源码在 SDK 管理的浏览器中执行，不在 Node/Bun 宿主内执行；不能导入 Node/Bun 模块、读写宿主文件或发起网络请求。需要 DOM/CSS/SVG 页面结构时，新工程可改选 HTML；已有工程沿用原类型。

## 必需与可选接口

- 必需 `export const config = {width, height, fps, duration}`。width/height/fps 为整数，duration 为正数秒；使用准备回执中的实际规格，duration 使用 Host 量化后的值。不要将示例规格覆盖到当前工程。
- 可选 `export async function setup(api)`。api 提供 `createCanvas(width,height)`、`loadImage(包内相对路径)`、`GlobalFonts.registerFromPath(包内相对路径,字体名)`、`width/height/fps/config/params/random`。图片应等待加载完成；注册的字体由 SDK 等待加载。setup 返回值作为 state 传入 render。当前浏览器适配器使用 `GlobalFonts.registerFromPath`，不要调用其他路线的 `registerFont`。
- 必需 `export function render(frame)`，可返回 Promise。frame 包含 `ctx/time/frame/index/fps/width/height/state/config/params/progress`。time 为秒；使用传入的帧时间和参数计算画面，不依赖之前绘制过哪些帧。width/height 是 config 的设计尺寸，SDK 负责缩放到导出尺寸。
- 可选 `export function dispose(state)`，可返回 Promise，用于释放自己创建的缓存等资源。

## 示例

先读取已有模板，保留当前规格。以下示例仅展示接口，创作时按用户要求完成画面、构图和运动，不把示例当作最终成片。仅在准备回执确实提供字体时注册示例字体路径。

```js
export const config = {width: 640, height: 360, fps: 24, duration: 3};

export function setup({GlobalFonts}) {
  GlobalFonts.registerFromPath('assets/studio-font.ttf', 'StudioFont');
}

export function render({ctx, width, height, time, params = {}}) {
  const progress = Math.min(1, Math.max(0, time / 0.8));
  ctx.fillStyle = '#101827';
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.font = '36px StudioFont, sans-serif';
  ctx.fillText(params.title || '动画标题', width / 2, height / 2 + 24 * (1 - progress));
}
```

## 创作约束

- 不使用 Date.now、RAF、定时器、无种子随机数或上一帧的累积状态。同一帧和参数在正播、跳帧、倒序与重新初始化时应一致。
- 图片、字体和静态相对导入的 JS 都使用当前工程内的离线资源。素材路径使用准备回执的映射，不能直接使用 artifact://、资产 UUID、绝对路径或远端 URL。
- 不增加 index.html、mg-canvas-entry.mjs 或 mg-canvas-runtime.mjs；这些由 SDK 在临时播放包中适配生成。固定保存、恢复和修改的作者入口始终是 scene.mjs。
- request.json 的输出尺寸、帧率和帧数由 Host 维护。新工程模板的 config 使用准备后的实际规格；已有工程重新 prepare 时保留原源码，Agent 按用户要求更新 config 中的创作时序，不能拿旧 config 覆盖 Host 的 request.json。设计尺寸可保留原值，SDK 会缩放到输出尺寸；config 始终保留必需字段。
- 音频沿用 Host 生成的 mg-audio.json。不要在场景中播放音频或创建另一套混音流程。
- 写好工程后调用 studio-code-video render。仅以 asset_ready 和真实视频资产回执交付；错误或取消都不能交付预览冒充视频。
