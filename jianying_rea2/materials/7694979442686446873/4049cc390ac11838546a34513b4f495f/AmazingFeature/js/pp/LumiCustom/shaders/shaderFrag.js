exports.source=`
//===begin_frag_code===
precision highp float;

// 预定义uniform
uniform sampler2D tDiffuse; // 源纹理A
uniform sampler2D tDiffuse1; // 源纹理B
uniform float progress; // = 0.0 [0, 1]
uniform float ratio; // = 1.0 [0.1, 2]

// 自定义可调参数
uniform float maxBlurRadius; // = 0.08 [0.02, 0.2] // 最大虚焦半径，控制转场的模糊强度

varying vec2 vUv; // UV坐标变量

vec4 transition(vec4 texel1, vec4 texel2, float progress) {
    // 转换为中心坐标系，修正宽高比保证模糊区域为正圆
    vec2 centeredUv = (vUv - 0.5) * vec2(ratio, 1.0);
    vec2 blurDir = normalize(centeredUv + 0.0001); // 径向模糊方向，避免除零错误

    vec4 resultColor;
    float currentBlurFactor;

    // 前半段：A图从清晰逐渐径向失焦
    if (progress < 0.5) {
        currentBlurFactor = progress * 2.0;
        vec4 blurredA = texel1;
        // 8次额外径向采样实现虚焦效果，总采样9次符合性能要求
        for(int i = 1; i <= 8; i++) {
            vec2 offset = blurDir * maxBlurRadius * currentBlurFactor * float(i) / 8.0;
            blurredA += texture2D(tDiffuse, vUv + offset);
        }
        resultColor = blurredA * (1.0 / 9.0);
    } 
    // 后半段：B图从完全虚焦逐渐对焦到清晰
    else {
        currentBlurFactor = (1.0 - progress) * 2.0;
        vec4 blurredB = texel2;
        for(int i = 1; i <= 8; i++) {
            vec2 offset = blurDir * maxBlurRadius * currentBlurFactor * float(i) / 8.0;
            blurredB += texture2D(tDiffuse1, vUv + offset);
        }
        resultColor = blurredB * (1.0 / 9.0);
    }

    return clamp(resultColor, 0.0, 1.0);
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