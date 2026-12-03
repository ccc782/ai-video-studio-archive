exports.source=`
//===begin_frag_code===
precision highp float;

// 预定义uniform
uniform sampler2D tDiffuse; // 源纹理
uniform sampler2D tDiffuse1; // 目标纹理
uniform float progress; // = 0.0 [0, 1] // 转场进度
uniform float ratio; // = 1.0 [0.1, 2]

// 自定义uniform参数
uniform float streakLength; // = 10 [1.0, 30.0] // 横向拖尾长度系数
uniform float streakIntensity; // = 1 [0.2, 1.5] // 拖尾强度控制
uniform float streakSmoothness; // = 0.5 [0.1, 1.0] // 拖尾衰减平滑度

varying vec2 vUv; // UV坐标变量

vec4 transition(vec4 texel1, vec4 texel2, float progress) {
    // 阶段进度计算：0~0.5为图A拉丝增强，0.5~1为图B收束减弱
    float forwardProgress = smoothstep(0.0, 0.5, progress);
    float reverseProgress = smoothstep(0.5, 1.0, progress);
    
    // ---- 计算图A横向拉丝颜色 ----
    vec3 colorSumA = vec3(0.0);
    float weightSumA = 0.0;
    for (int i = -4; i <= 4; i++) {
        float dist = abs(float(i));
        float weight = exp(-dist * streakSmoothness);
        float offset = float(i) * streakIntensity * forwardProgress / (streakLength * ratio);
        vec2 uv = clamp(vec2(vUv.x + offset, vUv.y), vec2(0.0), vec2(1.0));
        colorSumA += texture2D(tDiffuse, uv).rgb * weight;
        weightSumA += weight;
    }
    vec4 colorA = vec4(colorSumA / weightSumA, texel1.a);

    // ---- 计算图B横向收束颜色 ----
    vec3 colorSumB = vec3(0.0);
    float weightSumB = 0.0;
    for (int i = -4; i <= 4; i++) {
        float dist = abs(float(i));
        float weight = exp(-dist * streakSmoothness);
        float offset = float(i) * streakIntensity * (1.0 - reverseProgress) / (streakLength * ratio);
        vec2 uv = clamp(vec2(vUv.x + offset, vUv.y), vec2(0.0), vec2(1.0));
        colorSumB += texture2D(tDiffuse1, uv).rgb * weight;
        weightSumB += weight;
    }
    vec4 colorB = vec4(colorSumB / weightSumB, texel2.a);

    // ---- 在progress≈0.5附近平滑混合图A和图B效果 ----
    float mixFactor = smoothstep(0.4, 0.6, progress);
    vec4 finalColor = mix(colorA, colorB, mixFactor);

    // 保留原有的首尾帧混合逻辑，使边缘更自然
    finalColor = mix(texel1, finalColor, forwardProgress);
    finalColor = mix(finalColor, texel2, reverseProgress);
    
    return finalColor;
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