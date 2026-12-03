exports.source=`
//===begin_frag_code===
precision highp float;

// 预定义uniform
uniform sampler2D tDiffuse; // 源纹理
uniform float progress; // = 0.0 [0, 1] // 画面特效动态进度
uniform float ratio; // = 1.0 [0.1, 2] // 画面宽高比

// 自定义可调参数
uniform float grainStrength; // = 0.6 [0.0, 1.0] // 胶片颗粒强度
uniform float vignetteStrength; // = 0.7 [0.0, 1.0] // 边缘暗角强度
uniform float warmTintAmount; // = 0.5 [0.0, 1.0] // 怀旧暖黄色调强度
uniform float scanLineIntensity; // = 0.4 [0.0, 1.0] // CRT扫描线强度

varying vec2 vUv; // UV坐标变量

// 伪随机噪声生成函数
float random(vec2 st) {
    return fract(sin(dot(st.xy, vec2(12.9898, 78.233))) * 43758.5453);
}

vec4 effect(vec4 texel, float progress) {
    vec2 adjustedUv = vUv;
    // 校正宽高比
    adjustedUv.x *= ratio;
    
    // 1. 轻微画面抖动效果
    float jitterX = (random(vec2(progress * 12.3, 0.456)) - 0.5) * 0.004 * progress;
    float jitterY = (random(vec2(progress * 7.89, 0.123)) - 0.5) * 0.002 * progress;
    vec2 jitterUv = vec2(vUv.x + jitterX, vUv.y + jitterY);
    vec4 jitterTexel = texture2D(tDiffuse, clamp(jitterUv, 0.0, 1.0));
    
    // 2. 胶片对比度曲线：高光过曝，低光下沉
    vec3 col = jitterTexel.rgb;
    col = pow(col, vec3(0.9));
    col = smoothstep(0.02, 0.98, col * 1.1);
    
    // 3. 暖黄色怀旧色调
    vec3 warmTint = vec3(col.r * 1.1, col.g * 1.05, col.b * 0.9);
    col = mix(col, warmTint, warmTintAmount);
    
    // 4. CRT扫描线效果
    float scanLine = sin(vUv.y * 300.0) * 0.5 + 0.5;
    col *= 1.0 - scanLineIntensity * 0.3 * scanLine;
    
    // 5. 胶片颗粒噪声
    float grainNoise = random(floor(vUv * vec2(960.0, 960.0 / ratio)) + progress * 10.0);
    col += (grainNoise - 0.5) * 0.25 * grainStrength;
    
    // 6. 随机划痕和灰尘点
    float dust = 0.0;
    float scratch1 = smoothstep(0.005, 0.0, abs(jitterUv.y - random(vec2(floor(progress * 5.0), 1.2)) * 0.8 + 0.1));
    float scratch2 = smoothstep(0.003, 0.0, abs(jitterUv.x - random(vec2(floor(progress * 7.0), 3.4)) * 0.9 + 0.05));
    dust += scratch1 * 0.3 * progress;
    dust += scratch2 * 0.2 * progress;
    col -= dust;
    
    // 7. 边缘暗角效果
    vec2 centerUv = vUv - 0.5;
    centerUv.x *= ratio;
    float vignette = 1.0 - dot(centerUv, centerUv) * 2.5 * vignetteStrength;
    col *= clamp(vignette, 0.3, 1.0);
    
    // 限制色彩范围避免过曝
    col = clamp(col, 0.0, 1.0);
    
    return vec4(col, jitterTexel.a);
}

void main() {
    // Get the pixel color from both textures
    vec4 texel = texture2D(tDiffuse, vUv);

    // --- Effect Configration ---
    const float fadeInEnd = 0.1;
    const float fadeOutStart = 0.9;

    // 1. Calculate the effect's own progress.
    float effectProgress = clamp((progress - fadeInEnd) / (fadeOutStart - fadeInEnd), 0.0, 1.0);
    vec4 effectColor = effect(texel, effectProgress);

    // 2. Calculate the unified effect strength.
    float fadeInStrength = smoothstep(0.0, fadeInEnd, progress);
    float fadeOutStrength = 1.0 - smoothstep(fadeOutStart, 1.0, progress);
    float effectStrength = min(fadeInStrength, fadeOutStrength);

    // 3. Apply the blending.
    vec4 finalColor = mix(texel, effectColor, effectStrength);

    gl_FragColor = finalColor;
}
//===end_frag_code===
`;