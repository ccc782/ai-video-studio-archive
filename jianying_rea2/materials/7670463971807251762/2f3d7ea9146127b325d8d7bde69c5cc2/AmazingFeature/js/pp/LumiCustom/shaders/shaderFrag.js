exports.source=`
//===begin_frag_code===
precision highp float;

// 预定义uniform
uniform sampler2D tDiffuse; // 源纹理
uniform sampler2D tDiffuse1; // 目标纹理
uniform float progress; // = 0.0 [0.0, 1.0] // 转场进度
uniform float ratio; // = 1.0 [0.1, 2.0]

// 自定义uniform
uniform float panDistance; // = 0.30 [0.0, 1.0] // 甩镜头水平位移幅度
uniform float blurStrength; // = 0.05 [0.0, 0.2] // 运动模糊强度
uniform float switchPoint; // = 0.50 [0.0, 1.0] // A/B画面交替中心点
uniform float edgeSoftness; // = 0.16 [0.01, 0.4] // 交替区域柔和度

varying vec2 vUv; // 纹理坐标

vec4 directionalBlurWithBase(sampler2D tex, vec2 uv, vec2 dir, float radius, vec4 baseColor) {
    vec2 offset = dir * radius;
    vec2 uvNeg = clamp(uv - offset, 0.0, 1.0);
    vec2 uvPos = clamp(uv + offset, 0.0, 1.0);

    vec4 cNeg = texture2D(tex, uvNeg);
    vec4 cPos = texture2D(tex, uvPos);

    return baseColor * 0.5 + cNeg * 0.25 + cPos * 0.25;
}

vec4 transition(vec4 texel1, vec4 texel2, float progress) {
    float p = smoothstep(0.0, 1.0, progress);
    float whipEnvelope = sin(3.14159265 * p);

    float aspectComp = mix(1.0, 1.0 / max(ratio, 0.0001), 0.25);
    float pan = panDistance * aspectComp;

    vec2 uvA = clamp(vUv + vec2(pan * p, 0.0), 0.0, 1.0);
    vec2 uvB = clamp(vUv - vec2(pan * (1.0 - p), 0.0), 0.0, 1.0);

    vec4 baseA = texture2D(tDiffuse, uvA);
    vec4 baseB = texture2D(tDiffuse1, uvB);

    float blurRadius = blurStrength * whipEnvelope;
    vec2 blurDir = vec2(1.0, 0.0);

    vec4 blurA = directionalBlurWithBase(tDiffuse, uvA, blurDir, blurRadius, baseA);
    vec4 blurB = directionalBlurWithBase(tDiffuse1, uvB, blurDir, blurRadius, baseB);

    float edge = max(edgeSoftness, 0.0001);
    float mixAB = smoothstep(switchPoint - edge, switchPoint + edge, p);

    vec4 result = mix(blurA, blurB, mixAB);
    result.rgb = clamp(result.rgb, 0.0, 1.0);

    return result;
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