exports.source=`
//===begin_frag_code===
precision highp float;

// 预定义uniform
uniform sampler2D tDiffuse; // 源纹理
uniform float progress; // = 0.0 [0, 1] // 画面特效动态进度
uniform float ratio; // = 1.0 [0.1, 2]

// 自定义可调参数
uniform float grainIntensity; // = 0.3 [0.0, 1.0] // 全局颗粒噪点强度
uniform float vignetteIntensity; // = 0.4 [0.0, 1.0] // 四周暗角强度
uniform float scanlineAlpha; // = 0.2 [0.0, 0.5] // 横条扫描线透明度

varying vec2 vUv; // UV坐标变量

// 2D伪随机生成函数
float hash(vec2 p) {
    return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453);
}

vec4 effect(vec4 texel, float progress) {
    vec2 uv = vUv;
    vec4 result = texel;
    
    // 1. 9个独立横条分区处理
    float blockIndex = floor(uv.y * 9.0);
    vec2 blockId = vec2(blockIndex, 0.0);
    float blockRandom = hash(blockId + floor(progress * 10.0));
    
    // 分区随机水平偏移与色偏
    float blockOffset = (blockRandom - 0.5) * 0.03 * step(0.7, fract(progress * 3.0 + blockRandom));
    vec2 offsetUv = uv + vec2(blockOffset, 0.0);
    vec4 blockTexel = texture2D(tDiffuse, offsetUv);
    
    // 分区独立RGB色偏与色温偏移
    float colorShiftRandom = hash(blockId + 123.0 + floor(progress * 6.0));
    if(colorShiftRandom > 0.7) {
        float rOffset = (hash(blockId + 2.0) - 0.5) * 0.1;
        float gOffset = (hash(blockId + 3.0) - 0.5) * 0.05;
        float bOffset = (hash(blockId + 4.0) - 0.5) * 0.1;
        blockTexel.r = clamp(blockTexel.r + rOffset, 0.0, 1.0);
        blockTexel.g = clamp(blockTexel.g + gOffset, 0.0, 1.0);
        blockTexel.b = clamp(blockTexel.b + bOffset, 0.0, 1.0);
    }
    
    // 分区独立运动扫描线
    float scanDir = hash(blockId + 5.0);
    vec2 scanUv = uv;
    if(scanDir < 0.33) {
        scanUv.x += progress * hash(blockId + 6.0) * 2.0;
    } else if(scanDir < 0.66) {
        scanUv.y += progress * hash(blockId + 7.0) * 2.0;
    } else {
        scanUv.x += progress * hash(blockId + 6.0);
        scanUv.y += progress * hash(blockId + 7.0);
    }
    float scanLine = step(0.98, fract(scanUv.x * 40.0 + scanUv.y * 40.0));
    blockTexel.rgb += vec3(scanLine * scanlineAlpha);
    
    // 混合分区效果与原图
    result = mix(result, blockTexel, 0.6);
    
    // 2. 全局定时跳帧故障效果
    float glitchTrigger = step(0.97, fract(progress * 2.5));
    vec2 jumpUv = uv - vec2(0.0, 0.1 * glitchTrigger);
    vec4 jumpTexel = texture2D(tDiffuse, jumpUv);
    result = mix(result, jumpTexel, glitchTrigger * 0.8);
    // 瞬时负片效果
    if(glitchTrigger > 0.5) {
        result.rgb = mix(result.rgb, 1.0 - result.rgb, 0.4);
    }
    
    // 3. 全局颗粒噪点 暗部翻倍
    float grainNoise = hash(uv * vec2(100.0, 100.0) + floor(progress * 5.0));
    float luminance = dot(result.rgb, vec3(0.299, 0.587, 0.114));
    float grainFactor = mix(grainIntensity * 1.5, grainIntensity, luminance);
    result.rgb += (grainNoise - 0.5) * grainFactor;
    
    // 4. 鬼影重影效果
    float ghostTrigger = step(0.95, fract(progress * 0.3));
    vec2 ghostUv = uv + vec2(0.02, -0.01);
    vec4 ghostTexel = texture2D(tDiffuse, ghostUv);
    result = mix(result, ghostTexel, ghostTrigger * 0.2);
    
    // 5. 暗角效果
    vec2 centerUv = (vUv - 0.5) * vec2(ratio, 1.0);
    float dist = length(centerUv);
    float vignette = 1.0 - dist * vignetteIntensity;
    result.rgb *= vignette;
    
    // 全局朦胧雾感
    float fog = 1.0 - smoothstep(0.0, 1.2, dist);
    result.rgb = mix(result.rgb, vec3(0.9), fog * 0.05);
    
    return clamp(result, 0.0, 1.0);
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