exports.source=`
//===begin_frag_code===
precision highp float;

// 预定义uniform
uniform sampler2D tDiffuse; // 源纹理
uniform sampler2D tDiffuse1; // 目标纹理
uniform float progress; // = 0.0 [0, 1]
uniform float ratio; // = 1.0 [0.1, 2]

// 自定义控制参数
uniform float zoomStrength; // = 0.5 [0.1, 1.0] // 镜头推拉运镜的幅度强度

varying vec2 vUv; // UV坐标变量

vec4 transition(vec4 texel1, vec4 texel2, float progress) {
    // 转换为以画面中心为原点的坐标，修正宽高比
    vec2 centerUv = (vUv - 0.5) * vec2(ratio, 1.0);
    
    // 原图采样：随进度放大，模拟镜头前冲效果
    float scale1 = 1.0 + progress * zoomStrength;
    vec2 uv1 = centerUv / scale1 + 0.5;
    vec4 srcColor = texture2D(tDiffuse, uv1);
    
    // 目标图采样：随进度从放大状态恢复正常
    float scale2 = 1.0 + (1.0 - progress) * zoomStrength;
    vec2 uv2 = centerUv / scale2 + 0.5;
    vec4 dstColor = texture2D(tDiffuse1, uv2);
    
    // 平滑过渡混合两张画面
    float blendFactor = smoothstep(0.0, 1.0, progress);
    return mix(srcColor, dstColor, blendFactor);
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