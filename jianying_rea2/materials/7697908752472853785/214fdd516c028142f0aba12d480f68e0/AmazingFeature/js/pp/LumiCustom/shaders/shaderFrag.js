exports.source=`
//===begin_frag_code===
precision highp float;

// 预定义uniform
uniform sampler2D tDiffuse; // 源纹理
uniform sampler2D tDiffuse1; // 目标纹理
uniform float progress; // = 0.0 [0, 1] // 转场进度
uniform float ratio; // = 1.0 [0.1, 2]
uniform float spinCount; // = 2.0 [0.0, 6.0] // 转场过程中旋转的总圈数

varying vec2 vUv; // UV坐标变量

vec4 transition(vec4 texel1, vec4 texel2, float progress) {
    // 转换到以画面中心为原点的坐标空间
    vec2 centerUv = vUv - 0.5;
    centerUv.x *= ratio; // 修正宽高比避免拉伸变形
    
    float dist = length(centerUv);
    // 计算旋转角度：距离中心越远的像素旋转幅度越大，营造吸入漩涡效果
    float angle = progress * (1.0 - dist) * spinCount * 6.28318;
    float s = sin(angle);
    float c = cos(angle);
    
    // 旋转变换UV
    vec2 rotatedUv = vec2(
        centerUv.x * c - centerUv.y * s,
        centerUv.x * s + centerUv.y * c
    );
    rotatedUv.x /= ratio; // 还原宽高比
    rotatedUv += 0.5;
    rotatedUv = clamp(rotatedUv, 0.0, 1.0);
    
    // 对原纹理应用旋转扭曲，模拟被吸入的效果
    vec4 twistedSrc = texture2D(tDiffuse, rotatedUv);
    
    // 生成平滑过渡遮罩，从中心向外逐渐替换为目标纹理
    float blendFactor = smoothstep(1.0 - progress - 0.2, 1.0 - progress, dist);
    
    return mix(twistedSrc, texel2, blendFactor);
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