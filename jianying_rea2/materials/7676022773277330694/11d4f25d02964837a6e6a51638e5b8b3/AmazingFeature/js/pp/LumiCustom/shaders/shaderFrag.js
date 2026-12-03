exports.source=`
//===begin_frag_code===
precision highp float;

// 预定义uniform
uniform sampler2D tDiffuse; // 源纹理
uniform float progress; // = 0.0 [0, 1] // 画面特效动态进度
uniform float ratio; // = 1.0 [0.1, 2]

// 自定义可调参数
uniform float grainStrength; // = 0.7 [0.0, 1.0] // 胶片颗粒强度，对应heavy_grain预设
uniform float flickerAmount; // = 0.3 [0.0, 1.0] // 闪烁效果强度，对应high预设
uniform float scratchStrength; // = 0.1 [0.0, 1.0] // 竖条划痕整体强度
uniform float scratchDensity; // = 1.0 [0.0, 1.0] // 竖条划痕出现密度
uniform float shakeAmount; // = 0.5 [0.0, 1.0] // 放映机画面机械抖动强度

varying vec2 vUv; // 纹理坐标

float random(vec2 co) {
    return fract(sin(dot(co.xy ,vec2(12.9898,78.233))) * 43758.5453);
}

vec4 effect(vec4 texel, float p) {
    // 完全由shakeAmount控制抖动强度，0时完全无抖动
    vec2 shakeOffset = vec2(0.0);
    if(shakeAmount > 0.001) {
        shakeOffset = vec2(
            (random(vec2(p, 0.1)) - 0.5) * 0.006 * shakeAmount,
            (random(vec2(0.2, p)) - 0.5) * 0.006 / ratio * shakeAmount
        );
    }
    vec2 shookUv = vUv + shakeOffset;
    vec4 shookTexel = texture2D(tDiffuse, shookUv);
    
    // 转换为默片灰度色彩
    float luminance = dot(shookTexel.rgb, vec3(0.299, 0.587, 0.114));
    vec4 grayColor = vec4(vec3(luminance), shookTexel.a);
    
    // 叠加重胶片颗粒效果
    float grainNoise = random(vUv * vec2(200.0, 200.0 / ratio) + p * 10.0);
    grainNoise = grainNoise * 2.0 - 1.0;
    vec4 grainColor = grayColor + vec4(vec3(grainNoise * grainStrength * 0.25), 0.0);
    
    // 叠加默片放映机闪烁效果
    float flickerNoise = random(vec2(p * 50.0, 0.777));
    float flickerFactor = 1.0 - flickerAmount * 0.3 * flickerNoise;
    vec4 finalColor = grainColor * flickerFactor;

    // 老电影随机竖条划痕效果，完全由scratchDensity和scratchStrength共同控制
    if(scratchDensity > 0.001 && scratchStrength > 0.001) {
        float scratchLine = 0.0;
        // 第一根竖条，受密度参数控制是否显示
        float lineRandom = random(vec2(floor(p * 20.0) * 13.79, 0.123));
        if(lineRandom < scratchDensity * 0.8) {
            float linePos = lineRandom;
            float lineWidth = 0.001 + random(vec2(linePos, p * 2.0)) * 0.002;
            float lineIntensity = (0.15 + random(vec2(linePos, p * 3.0)) * 0.35) * scratchStrength;
            if(abs(vUv.x - linePos) < lineWidth) {
                scratchLine = 1.0;
            }
            // 叠加第二根竖条
            float lineRandom2 = random(vec2(floor(p * 30.0) * 7.91, 0.456));
            if(lineRandom2 < scratchDensity * 0.7) {
                float linePos2 = lineRandom2;
                if(abs(vUv.x - linePos2) < lineWidth * 0.6) {
                    scratchLine = max(scratchLine, 0.7);
                }
            }
        }
        finalColor.rgb = mix(finalColor.rgb, vec3(1.0), scratchLine * scratchStrength);
    }
    
    return clamp(finalColor, 0.0, 1.0);
}

void main() {
    vec4 texel = texture2D(tDiffuse, vUv);
    vec4 effectColor = effect(texel, progress);
    gl_FragColor = clamp(effectColor, 0.0, 1.0);
}
//===end_frag_code===
`;