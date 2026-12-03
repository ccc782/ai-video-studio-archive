exports.source=`
//===begin_frag_code===
precision highp float;

// 预定义uniform
uniform sampler2D tDiffuse; // 源纹理
uniform sampler2D tDiffuse1; // 目标纹理
uniform float progress; // = 0.0 [0, 1] // 转场进度
uniform float ratio; // = 1.0 [0.1, 2]

// 自定义uniform
uniform float edgeWidth; // = 0.12 [0.01, 0.4] // 骰翻棱边过渡宽度
uniform float tumblePower; // = 1.2 [0.5, 3.0] // 翻滚速度曲线
uniform float bFaceMinBrightness; // = 0.22 [0.0, 1.0] // B面起始亮度

varying vec2 vUv; // 纹理坐标

vec4 transition(vec4 texel1, vec4 texel2, float progress) {
    if (progress <= 0.0) return texel1;
    if (progress >= 1.0) return texel2;

    float p = clamp(progress, 0.0, 1.0);
    float eased = p * p * (3.0 - 2.0 * p);
    eased = pow(eased, tumblePower);

    float x = clamp((vUv.x - 0.5) * ratio + 0.5, 0.0, 1.0);

    float w = max(edgeWidth, 0.0001);
    float pivot = -w + (1.0 + 2.0 * w) * eased;

    float revealB = 1.0 - smoothstep(pivot, pivot + w, x);

    float edgeCenter = pivot + 0.5 * w;
    float edgeBand = 1.0 - smoothstep(0.0, w * 1.5, abs(x - edgeCenter));

    float aShade = mix(1.0, 0.78, edgeBand * (1.0 - revealB));
    float bShade = mix(bFaceMinBrightness, 1.0, eased);

    vec3 colA = texel1.rgb * aShade;
    vec3 colB = texel2.rgb * bShade;

    vec3 rgb = mix(colA, colB, revealB);
    rgb = clamp(rgb, 0.0, 1.0);

    float alpha = mix(texel1.a, texel2.a, revealB);
    return vec4(rgb, alpha);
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