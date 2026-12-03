exports.source=`
//===begin_frag_code===
precision highp float;

// 预定义uniform
uniform sampler2D tDiffuse; // 源纹理
uniform sampler2D tDiffuse1; // 目标纹理
uniform float progress; // = 0.0 [0, 1] // 转场进度
uniform float ratio; // = 1.0 [0.1, 2]

// 自定义控制参数
uniform float driftSpeed; // = 1 [0.0, 2.0] // 颗粒横向飘移速度
uniform float grainDensity; // = 1.1 [0.5, 3.0] // 颗粒密度
uniform float grainIntensity; // = 2 [0.0, 2.0] // 颗粒明暗强度

varying vec2 vUv; // UV坐标变量

// 2D哈希函数生成高频随机噪声
float hash(vec2 p) {
    return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453);
}

vec4 transition(vec4 texel1, vec4 texel2, float progress) {
    // 严格保证首尾帧正确性
    if (progress <= 0.0) return texel1;
    if (progress >= 1.0) return texel2;

    const float midPoint = 0.5;
    vec4 finalColor;

    if (progress < midPoint) {
        // 溶解阶段：原图 -> 颗粒场
        float dissolveProgress = progress / midPoint;
        
        // 计算随进度变化的横向飘移偏移
        vec2 distortedUv = vUv;
        float driftOffset = driftSpeed * dissolveProgress * hash(distortedUv + dissolveProgress) * 0.1;
        distortedUv.x += driftOffset;
        
        // 采样偏移后的原图
        vec4 sampledTex = texture2D(tDiffuse, distortedUv);
        
        // 生成高频颗粒噪声
        float grain = hash(distortedUv * grainDensity * 100.0);
        float noiseThreshold = dissolveProgress;
        
        // 生成颗粒颜色（无圆形结构的细点）
        vec4 grainColor = vec4(vec3(clamp(grain * grainIntensity, 0.0, 1.0)), 1.0);
        
        // 随进度增加颗粒占比
        float mixFactor = step(grain, noiseThreshold) * dissolveProgress;
        finalColor = mix(sampledTex, grainColor, mixFactor);
    } else {
        // 凝结阶段：颗粒场 -> 目标图
        float condenseProgress = (progress - midPoint) / midPoint;
        
        // 横向飘移随进度逐渐减小
        vec2 distortedUv = vUv;
        float driftOffset = driftSpeed * (1.0 - condenseProgress) * hash(distortedUv + (1.0 - condenseProgress)) * 0.1;
        distortedUv.x += driftOffset;
        
        // 采样偏移后的目标图
        vec4 sampledTex = texture2D(tDiffuse1, distortedUv);
        
        // 颗粒噪声强度随进度递减
        float grain = hash(distortedUv * grainDensity * 100.0);
        float noiseThreshold = 1.0 - condenseProgress;
        
        // 生成颗粒颜色
        vec4 grainColor = vec4(vec3(clamp(grain * grainIntensity, 0.0, 1.0)), 1.0);
        
        // 随进度增加目标图占比
        float mixFactor = step(grain, noiseThreshold) * (1.0 - condenseProgress);
        finalColor = mix(sampledTex, grainColor, mixFactor);
    }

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