exports.source=`
//===begin_frag_code===
precision highp float;

uniform sampler2D tDiffuse; // 源纹理
uniform sampler2D tDiffuse1; // 第二源纹理
uniform float progress; // = 0.0 [0.0, 1.0]
uniform float ratio; // = 1.0 [0.1, 2.0]

uniform float blurStrength; // = 0.85 [0.0, 2.0] // 径向模糊强度
uniform float zoomStrength; // = 0.35 [0.0, 1.0] // 缩放位移强度
uniform float dimStrength; // = 0.32 [0.0, 1.0] // 中段压暗强度

varying vec2 vUv; // 纹理坐标

vec4 transition(vec4 texel1, vec4 texel2, float progress) {
    if (progress <= 0.0) return texel1;
    if (progress >= 1.0) return texel2;

    float p = smoothstep(0.0, 1.0, progress);
    vec2 center = vec2(0.5, 0.5);

    vec2 d = vUv - center;
    vec2 dAspect = vec2(d.x * ratio, d.y);
    float lenD = length(dAspect);
    vec2 dirAspect = (lenD > 1e-5) ? (dAspect / lenD) : vec2(0.0);
    vec2 dir = vec2(dirAspect.x / ratio, dirAspect.y);

    float aBlurPhase = smoothstep(0.0, 0.5, p);
    float bBlurPhase = 1.0 - smoothstep(0.5, 1.0, p);

    float aAmount = blurStrength * aBlurPhase;
    float bAmount = blurStrength * bBlurPhase;

    float aZoom = zoomStrength * aBlurPhase;
    float bZoom = zoomStrength * bBlurPhase;

    vec2 aBaseUv = vUv - dir * aZoom;
    vec2 bBaseUv = vUv + dir * bZoom;

    vec4 aCol = vec4(0.0);
    vec4 bCol = vec4(0.0);

    float w0 = 0.28;
    float w1 = 0.24;
    float w2 = 0.20;
    float w3 = 0.16;
    float w4 = 0.12;

    aCol += texture2D(tDiffuse, clamp(aBaseUv - dir * (aAmount * 0.00), 0.0, 1.0)) * w0;
    aCol += texture2D(tDiffuse, clamp(aBaseUv - dir * (aAmount * 0.25), 0.0, 1.0)) * w1;
    aCol += texture2D(tDiffuse, clamp(aBaseUv - dir * (aAmount * 0.50), 0.0, 1.0)) * w2;
    aCol += texture2D(tDiffuse, clamp(aBaseUv - dir * (aAmount * 0.75), 0.0, 1.0)) * w3;
    aCol += texture2D(tDiffuse, clamp(aBaseUv - dir * (aAmount * 1.00), 0.0, 1.0)) * w4;

    bCol += texture2D(tDiffuse1, clamp(bBaseUv + dir * (bAmount * 0.00), 0.0, 1.0)) * w0;
    bCol += texture2D(tDiffuse1, clamp(bBaseUv + dir * (bAmount * 0.25), 0.0, 1.0)) * w1;
    bCol += texture2D(tDiffuse1, clamp(bBaseUv + dir * (bAmount * 0.50), 0.0, 1.0)) * w2;
    bCol += texture2D(tDiffuse1, clamp(bBaseUv + dir * (bAmount * 0.75), 0.0, 1.0)) * w3;
    bCol += texture2D(tDiffuse1, clamp(bBaseUv + dir * (bAmount * 1.00), 0.0, 1.0)) * w4;

    float aLum = 1.0 - dimStrength * smoothstep(0.0, 0.6, p);
    float bLum = 1.0 - dimStrength * (1.0 - smoothstep(0.4, 1.0, p));

    aCol.rgb *= aLum;
    bCol.rgb *= bLum;

    vec4 outCol = mix(aCol, bCol, p);
    outCol.rgb = clamp(outCol.rgb, 0.0, 1.0);
    outCol.a = mix(texel1.a, texel2.a, p);
    return outCol;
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