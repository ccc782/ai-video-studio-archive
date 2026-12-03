exports.source=`
//===begin_frag_code===
precision highp float;

// 预定义uniform
uniform sampler2D tDiffuse; // 源纹理A
uniform sampler2D tDiffuse1; // 目标纹理B
uniform float progress; // = 0.0 [0, 1] // 转场进度
uniform float ratio; // = 1.0 [0.1, 2]

// 自定义可调参数
uniform float maxZoom; // = 2.5 [1.5, 4.0] // 最大缩放倍数
uniform float blurStrength; // = 0.15 [0.01, 0.3] // 径向模糊最大强度
uniform float flashThreshold; // = 0.1 [0.01, 0.2] // 白屏过渡宽度

varying vec2 vUv; // 纹理坐标

vec4 transition(vec4 texel1, vec4 texel2, float progress) {
    const float midPoint = 0.5;
    float flashMin = midPoint - flashThreshold * 0.5;
    float flashMax = midPoint + flashThreshold * 0.5;
    
    // 白闪过渡处理
    if (progress >= flashMin && progress <= flashMax) {
        float flashAlpha = smoothstep(flashMin, midPoint, progress) * (1.0 - smoothstep(midPoint, flashMax, progress));
        return mix(progress < midPoint ? texel1 : texel2, vec4(1.0), flashAlpha);
    }
    
    vec2 center = vec2(0.5, 0.5);
    const int sampleCount = 5;
    
    // 前半段：A画面放大+径向模糊
    if (progress < midPoint) {
        float phase = progress * 2.0;
        float zoom = 1.0 + (maxZoom - 1.0) * phase;
        float blur = blurStrength * phase;
        
        vec2 uv = vUv - center;
        uv.x *= ratio;
        vec2 radialDir = normalize(uv);
        uv /= zoom;
        uv.x /= ratio;
        uv += center;
        
        vec4 sum = vec4(0.0);
        for (int i = 0; i < sampleCount; i++) {
            float offset = float(i) / float(sampleCount - 1) * blur;
            vec2 sampleUv = clamp(uv + radialDir * offset, 0.0, 1.0);
            sum += texture2D(tDiffuse, sampleUv);
        }
        return sum / float(sampleCount);
    } 
    // 后半段：B画面缩小+径向模糊消失
    else {
        float phase = (progress - midPoint) * 2.0;
        float zoom = maxZoom - (maxZoom - 1.0) * phase;
        float blur = blurStrength * (1.0 - phase);
        
        vec2 uv = vUv - center;
        uv.x *= ratio;
        vec2 radialDir = normalize(uv);
        uv /= zoom;
        uv.x /= ratio;
        uv += center;
        
        vec4 sum = vec4(0.0);
        for (int i = 0; i < sampleCount; i++) {
            float offset = float(i) / float(sampleCount - 1) * blur;
            vec2 sampleUv = clamp(uv + radialDir * offset, 0.0, 1.0);
            sum += texture2D(tDiffuse1, sampleUv);
        }
        return sum / float(sampleCount);
    }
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