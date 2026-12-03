exports.source=`
//===begin_frag_code===
precision highp float;

// 预定义uniform
uniform sampler2D tDiffuse; // 源纹理A
uniform sampler2D tDiffuse1; // 目标纹理B
uniform float progress; // = 0.0 [0, 1] // 转场进度
uniform float ratio; // = 1.0 [0.1, 2] // 画面宽高比

// 自定义可调节参数
uniform float jitterStrength; // = 0.1 [0.0, 0.5] // 画面抖动最大幅度
uniform float aberrationStrength; // = 0.03 [0.0, 0.1] // RGB色差偏移强度
uniform float strobeFreq; // = 30.0 [10.0, 60.0] // 频闪频率，数值越高闪切越快

varying vec2 vUv; // 纹理坐标

// 伪随机函数
float rand(vec2 co) {
    return fract(sin(dot(co.xy, vec2(12.9898, 78.233))) * 43758.5453);
}

vec4 transition(vec4 texel1, vec4 texel2, float progress) {
    // 抖动强度随转场进度变化：开始上升，中间峰值，结束下降
    float jitterFactor = smoothstep(0.0, 0.3, progress) * (1.0 - smoothstep(0.7, 1.0, progress));
    
    // 计算随机抖动偏移，适配宽高比避免拉伸
    float offsetX = (rand(vec2(progress * 100.0, vUv.y)) - 0.5) * 2.0 * jitterStrength * jitterFactor / ratio;
    float offsetY = (rand(vec2(vUv.x, progress * 100.0)) - 0.5) * 2.0 * jitterStrength * jitterFactor;
    vec2 offset = vec2(offsetX, offsetY);
    
    // 色差偏移量
    float aberrationOffset = aberrationStrength * jitterFactor;
    
    // 频闪判断：随机选择当前帧是否插入B画面预览
    float stepId = floor(progress * strobeFreq);
    float strobeOn = rand(vec2(stepId, stepId)) > 0.5 ? 1.0 : 0.0;
    
    // 采样带抖动和色差的A画面
    float r1 = texture2D(tDiffuse, vUv + offset + vec2(aberrationOffset, 0.0)).r;
    float g1 = texture2D(tDiffuse, vUv + offset).g;
    float b1 = texture2D(tDiffuse, vUv + offset - vec2(aberrationOffset, 0.0)).b;
    vec4 color1 = vec4(r1, g1, b1, 1.0);
    
    // 采样带抖动和色差的B画面
    float r2 = texture2D(tDiffuse1, vUv + offset + vec2(aberrationOffset, 0.0)).r;
    float g2 = texture2D(tDiffuse1, vUv + offset).g;
    float b2 = texture2D(tDiffuse1, vUv + offset - vec2(aberrationOffset, 0.0)).b;
    vec4 color2 = vec4(r2, g2, b2, 1.0);
    
    // 计算混合权重：频闪时额外增加B的占比，模拟插入B帧
    float mixFactor = clamp(progress + strobeOn * 0.3 * (1.0 - 2.0 * abs(progress - 0.5)), 0.0, 1.0);
    
    // 帧残留效果：叠加低透明度拖影
    float trailAlpha = 0.2 * jitterFactor * fract(progress * 10.0);
    vec4 trailColor = mix(texel1, texel2, progress) * trailAlpha;
    
    vec4 finalColor = mix(color1, color2, mixFactor) + trailColor;
    return clamp(finalColor, 0.0, 1.0);
}

void main() {
    // Get the pixel color from both textures
    vec4 texel1 = texture2D(tDiffuse, vUv);
    vec4 texel2 = texture2D(tDiffuse1, vUv);

    // --- Transition Configuration ---
    const float fadeInEnd = 0.1;
    const float fadeOutStart = 0.9;

    // 1. Calculate the transition's own progress.
    float transitionProgress = clamp((progress - fadeInEnd) / (fadeOutStart - fadeInEnd), 0.0, 1.0);
    vec4 transitionColor = transition(texel1, texel2, transitionProgress);

    // 2. Calculate smooth blending factors for the start and end zones.
    float blendInFactor = smoothstep(0.0, fadeInEnd, progress);
    float blendOutFactor = smoothstep(fadeOutStart, 1.0, progress);

    // 3. Apply the blending.
    vec4 finalColor = mix(texel1, transitionColor, blendInFactor);
    finalColor = mix(finalColor, texel2, blendOutFactor);
    
    gl_FragColor = finalColor;
}
//===end_frag_code===
`;