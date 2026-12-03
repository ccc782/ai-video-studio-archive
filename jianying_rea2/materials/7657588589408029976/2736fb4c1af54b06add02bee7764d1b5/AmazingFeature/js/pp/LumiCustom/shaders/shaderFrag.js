exports.source=`
//===begin_frag_code===
precision highp float;

// 预定义uniform
uniform sampler2D tDiffuse; // 源纹理
uniform float progress; // = 0.0 [0, 1] // 画面特效进度
uniform float ratio; // = 1.0 [0.1, 2]

// 自定义uniform参数
uniform float grainIntensity; // = 0.15 [0.0, 0.3] // 胶片颗粒噪点强度
uniform float flickerProbability; // = 0.02 [0.0, 0.1] // 黑白闪烁出现的概率
uniform vec2 colorShiftAmount; // = vec2(0.002, 0.001) // RGB通道分离偏移量
uniform float vignetteIntensity; // = 0.6 [0.0, 1.0] // 边缘暗角强度
uniform float saturation; // = 0.6 [0.2, 1.0] // 画面饱和度，越低越复古
uniform float lightFlickerAmplitude; // = 0.05 [0.0, 0.15] // 光影明暗起伏幅度

varying vec2 vUv; // UV坐标变量

// 伪随机噪声函数
float rand(vec2 co) {
    return fract(sin(dot(co.xy, vec2(12.9898, 78.233))) * 43758.5453);
}

vec4 effect(vec4 texel, float effectProgress) {
    // 1. RGB通道分离，模拟复古色彩偏移
    vec2 uvR = vUv + vec2(colorShiftAmount.x * effectProgress, 0.0);
    vec2 uvG = vUv + vec2(0.0, colorShiftAmount.y * effectProgress);
    vec2 uvB = vUv;
    
    vec4 shiftedColor;
    shiftedColor.r = texture2D(tDiffuse, uvR).r;
    shiftedColor.g = texture2D(tDiffuse, uvG).g;
    shiftedColor.b = texture2D(tDiffuse, uvB).b;
    shiftedColor.a = texel.a;
    
    // 2. 低饱和度复古调色
    vec3 gray = vec3(dot(shiftedColor.rgb, vec3(0.299, 0.587, 0.114)));
    vec3 desaturatedColor = mix(shiftedColor.rgb, gray, 1.0 - saturation);
    vec4 desaturated = vec4(desaturatedColor, shiftedColor.a);
    
    // 3. 生成胶片颗粒噪点
    float grain = rand(vUv + fract(effectProgress * 100.0)) * 2.0 - 1.0;
    vec4 grainedColor = desaturated + vec4(vec3(grain * grainIntensity * effectProgress), 0.0);
    
    // 4. 随机黑白闪烁效果
    float flickerRand = rand(vec2(fract(effectProgress * 50.0), vUv.y));
    float flicker = 1.0;
    if(flickerRand < flickerProbability * effectProgress) {
        flicker = flickerRand < flickerProbability * effectProgress * 0.5 ? 1.4 : 0.4;
    }
    vec4 flickeredColor = grainedColor * flicker;
    
    // 5. 轻微明暗起伏
    float lightWave = sin(effectProgress * 8.0 + rand(vUv) * 3.14159) * lightFlickerAmplitude;
    vec4 lightenedColor = flickeredColor * (1.0 + lightWave);
    
    // 6. 动态边缘暗角（中心缓慢移动）
    vec2 center = vec2(0.5, 0.5) + vec2(sin(effectProgress * 2.0) * 0.05, cos(effectProgress * 1.5) * 0.05);
    vec2 uvToCenter = vUv - center;
    uvToCenter.x *= ratio;
    float distanceToCenter = length(uvToCenter);
    float vignette = smoothstep(0.6, 0.3, distanceToCenter);
    vignette = mix(1.0, vignette, vignetteIntensity * effectProgress);
    vec4 vignettedColor = lightenedColor * vignette;
    
    // 限制颜色值在合理范围
    return clamp(vignettedColor, 0.0, 1.0);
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