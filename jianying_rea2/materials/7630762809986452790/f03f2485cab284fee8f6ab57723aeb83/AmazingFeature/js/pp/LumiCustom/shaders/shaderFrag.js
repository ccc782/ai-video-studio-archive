exports.source=`
//===begin_frag_code===
precision highp float;

// 预定义uniform
uniform sampler2D tDiffuse; // 源纹理A
uniform sampler2D tDiffuse1; // 目标纹理B
uniform float progress; // = 0.0 [0, 1] // 转场进度
uniform float ratio; // = 1.0 [0.1, 2] // 画面宽高比

// 自定义可调节参数
uniform float maxBlur; // = 35.0 [1.0, 100.0] // 最大模糊像素值
uniform float dollyStrength; // = 0.3 [0.0, 1.0] // 推镜缩放强度
uniform vec2 centerOffset; // = vec2(0.0, 0.2) // 透视中心偏移量，y正方向为向下偏移

varying vec2 vUv; // 纹理坐标

// 简化5点高斯模糊实现
vec4 blur(sampler2D tex, vec2 uv, float radius) {
    float uvStep = radius / 1000.0;
    vec4 color = texture2D(tex, uv) * 0.5;
    color += texture2D(tex, uv + vec2(uvStep, 0.0)) * 0.125;
    color += texture2D(tex, uv + vec2(-uvStep, 0.0)) * 0.125;
    color += texture2D(tex, uv + vec2(0.0, uvStep)) * 0.125;
    color += texture2D(tex, uv + vec2(0.0, -uvStep)) * 0.125;
    return clamp(color, 0.0, 1.0);
}

vec4 transition(vec4 texel1, vec4 texel2, float progress) {
    // 计算A面推镜UV与模糊效果
    vec2 centeredUvA = vUv - (vec2(0.5) + centerOffset);
    centeredUvA.x *= ratio;
    float scaleA = 1.0 + progress * dollyStrength;
    centeredUvA /= scaleA;
    centeredUvA.x /= ratio;
    vec2 uvA = centeredUvA + (vec2(0.5) + centerOffset);
    float blurA = progress * maxBlur;
    vec4 colorA = blur(tDiffuse, uvA, blurA);
    
    // 计算B面推镜UV与模糊效果
    vec2 centeredUvB = vUv - (vec2(0.5) + centerOffset);
    centeredUvB.x *= ratio;
    float scaleB = 1.0 + (1.0 - progress) * dollyStrength;
    centeredUvB /= scaleB;
    centeredUvB.x /= ratio;
    vec2 uvB = centeredUvB + (vec2(0.5) + centerOffset);
    float blurB = (1.0 - progress) * maxBlur;
    vec4 colorB = blur(tDiffuse1, uvB, blurB);
    
    // 平滑混合两个画面
    return mix(colorA, colorB, progress);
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