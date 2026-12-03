exports.source=`
//===begin_frag_code===
precision highp float;

// 预定义uniform
uniform sampler2D tDiffuse; // 源纹理
uniform sampler2D tDiffuse1; // 目标纹理
uniform float progress; // = 0.0 [0.0, 1.0] // 转场进度
uniform float ratio; // = 1.0 [0.1, 2.0]

// 可调参数
uniform float blurStrength; // = 1.4 [0.0, 3.0] // 运动模糊强度
uniform float panAmount; // = 0.38 [0.0, 1.0] // 画面平移幅度
uniform float panDirection; // = 1.0 [-1.0, 1.0] // 平移方向：>=0向左甩，<0向右甩
uniform float dividerTilt; // = 0.12 [-1.0, 1.0] // 分割线倾斜程度
uniform float edgeSoftness; // = 0.06 [0.0, 0.3] // 分割边缘柔和度

varying vec2 vUv; // 纹理坐标

vec4 transition(vec4 texel1, vec4 texel2, float progress) {
    float p = clamp(progress, 0.0, 1.0);
    float e = p * p * (3.0 - 2.0 * p);              // smooth easing
    float peak = 4.0 * e * (1.0 - e);               // mid-point velocity peak
    float sgn = (panDirection < 0.0) ? -1.0 : 1.0;  // direction sign

    float shiftA = -sgn * e * panAmount;
    float shiftB =  sgn * (1.0 - e) * panAmount;
    float blur = 0.06 * blurStrength * peak;

    vec2 uvA = clamp(vUv + vec2(shiftA, 0.0), 0.0, 1.0);
    vec2 uvB = clamp(vUv + vec2(shiftB, 0.0), 0.0, 1.0);

    vec2 blurOffset = vec2(blur, 0.0);

    vec4 aC = texture2D(tDiffuse, uvA);
    vec4 aP = texture2D(tDiffuse, clamp(uvA + blurOffset, 0.0, 1.0));
    vec4 aN = texture2D(tDiffuse, clamp(uvA - blurOffset, 0.0, 1.0));
    vec4 blurredA = aC * 0.5 + aP * 0.25 + aN * 0.25;

    vec4 bC = texture2D(tDiffuse1, uvB);
    vec4 bP = texture2D(tDiffuse1, clamp(uvB + blurOffset, 0.0, 1.0));
    vec4 bN = texture2D(tDiffuse1, clamp(uvB - blurOffset, 0.0, 1.0));
    vec4 blurredB = bC * 0.5 + bP * 0.25 + bN * 0.25;

    float coord = mix(1.0 - vUv.x, vUv.x, step(0.0, sgn));
    float split = -0.2 + 1.4 * e + (vUv.y - 0.5) * (dividerTilt / max(ratio, 0.0001));
    float soft = edgeSoftness + 0.08 * peak;
    float mask = 1.0 - smoothstep(split - soft, split + soft, coord);

    return mix(blurredA, blurredB, mask);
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