exports.source=`
//===begin_frag_code===
precision highp float;

// 预定义uniform
uniform sampler2D tDiffuse; // 源纹理
uniform sampler2D tDiffuse1; // 目标纹理
uniform float progress; // = 0.0 [0.0, 1.0] // 转场进度
uniform float ratio; // = 1.0 [0.1, 2.0]

// 自定义uniform
uniform float curve; // = 1.0 [0.5, 3.0] // 转场速度曲线，越大越后段加速

varying vec2 vUv; // 纹理坐标

vec4 transition(vec4 texel1, vec4 texel2, float progress) {
    // 实现从texel1到texel2的过渡效果
    // progress为0时应该返回texel1
    // progress为1时应该返回texel2
    // 示例：return mix(texel1, texel2, progress); // 正确的过渡方向
    // 错误示例：return mix(texel2, texel1, progress); // 错误的过渡方向
    float t = pow(clamp(progress, 0.0, 1.0), curve);
    t = t * t * (3.0 - 2.0 * t);
    return mix(texel1, texel2, t);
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