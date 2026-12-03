#pragma clang diagnostic ignored "-Wmissing-prototypes"

#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

struct buffer_t
{
    float2 centerOffset;
    float ratio;
    float dollyStrength;
    float maxBlur;
    float progress;
};

struct main0_out
{
    float4 gl_FragColor [[color(0)]];
};

struct main0_in
{
    float2 vUv [[user(vUv)]];
};

static inline __attribute__((always_inline))
float4 blur(texture2d<float> tex, sampler texSmplr, thread const float2& uv, thread const float& radius)
{
    float uvStep = radius / 1000.0;
    float4 color = tex.sample(texSmplr, uv) * 0.5;
    color += (tex.sample(texSmplr, (uv + float2(uvStep, 0.0))) * 0.125);
    color += (tex.sample(texSmplr, (uv + float2(-uvStep, 0.0))) * 0.125);
    color += (tex.sample(texSmplr, (uv + float2(0.0, uvStep))) * 0.125);
    color += (tex.sample(texSmplr, (uv + float2(0.0, -uvStep))) * 0.125);
    return fast::clamp(color, float4(0.0), float4(1.0));
}

static inline __attribute__((always_inline))
float4 transition(thread const float4& texel1, thread const float4& texel2, thread const float& progress, thread float2& vUv, constant float2& centerOffset, constant float& ratio, constant float& dollyStrength, constant float& maxBlur, texture2d<float> tDiffuse, sampler tDiffuseSmplr, texture2d<float> tDiffuse1, sampler tDiffuse1Smplr)
{
    float2 centeredUvA = vUv - (float2(0.5) + centerOffset);
    centeredUvA.x *= ratio;
    float scaleA = 1.0 + (progress * dollyStrength);
    centeredUvA /= float2(scaleA);
    centeredUvA.x /= ratio;
    float2 uvA = centeredUvA + (float2(0.5) + centerOffset);
    float blurA = progress * maxBlur;
    float2 param = uvA;
    float param_1 = blurA;
    float4 colorA = blur(tDiffuse, tDiffuseSmplr, param, param_1);
    float2 centeredUvB = vUv - (float2(0.5) + centerOffset);
    centeredUvB.x *= ratio;
    float scaleB = 1.0 + ((1.0 - progress) * dollyStrength);
    centeredUvB /= float2(scaleB);
    centeredUvB.x /= ratio;
    float2 uvB = centeredUvB + (float2(0.5) + centerOffset);
    float blurB = (1.0 - progress) * maxBlur;
    float2 param_2 = uvB;
    float param_3 = blurB;
    float4 colorB = blur(tDiffuse1, tDiffuse1Smplr, param_2, param_3);
    return mix(colorA, colorB, float4(progress));
}

fragment main0_out main0(main0_in in [[stage_in]], constant buffer_t& buffer, texture2d<float> tDiffuse [[texture(0)]], texture2d<float> tDiffuse1 [[texture(1)]], sampler tDiffuseSmplr [[sampler(0)]], sampler tDiffuse1Smplr [[sampler(1)]])
{
    main0_out out = {};
    float4 texel1 = tDiffuse.sample(tDiffuseSmplr, in.vUv);
    float4 texel2 = tDiffuse1.sample(tDiffuse1Smplr, in.vUv);
    float transitionProgress = fast::clamp((buffer.progress - 0.100000001490116119384765625) / 0.800000011920928955078125, 0.0, 1.0);
    float4 param = texel1;
    float4 param_1 = texel2;
    float param_2 = transitionProgress;
    float4 transitionColor = transition(param, param_1, param_2, in.vUv, buffer.centerOffset, buffer.ratio, buffer.dollyStrength, buffer.maxBlur, tDiffuse, tDiffuseSmplr, tDiffuse1, tDiffuse1Smplr);
    float blendInFactor = smoothstep(0.0, 0.100000001490116119384765625, buffer.progress);
    float blendOutFactor = smoothstep(0.89999997615814208984375, 1.0, buffer.progress);
    float4 finalColor = mix(texel1, transitionColor, float4(blendInFactor));
    finalColor = mix(finalColor, texel2, float4(blendOutFactor));
    out.gl_FragColor = finalColor;
    return out;
}

