#pragma clang diagnostic ignored "-Wmissing-prototypes"

#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

struct buffer_t
{
    float tumblePower;
    float ratio;
    float edgeWidth;
    float bFaceMinBrightness;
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
float4 transition(thread const float4& texel1, thread const float4& texel2, thread const float& progress, constant float& tumblePower, thread float2& vUv, constant float& ratio, constant float& edgeWidth, constant float& bFaceMinBrightness)
{
    if (progress <= 0.0)
    {
        return texel1;
    }
    if (progress >= 1.0)
    {
        return texel2;
    }
    float p = fast::clamp(progress, 0.0, 1.0);
    float eased = (p * p) * (3.0 - (2.0 * p));
    eased = pow(eased, tumblePower);
    float x = fast::clamp(((vUv.x - 0.5) * ratio) + 0.5, 0.0, 1.0);
    float w = fast::max(edgeWidth, 9.9999997473787516355514526367188e-05);
    float pivot = (-w) + ((1.0 + (2.0 * w)) * eased);
    float revealB = 1.0 - smoothstep(pivot, pivot + w, x);
    float edgeCenter = pivot + (0.5 * w);
    float edgeBand = 1.0 - smoothstep(0.0, w * 1.5, abs(x - edgeCenter));
    float aShade = mix(1.0, 0.7799999713897705078125, edgeBand * (1.0 - revealB));
    float bShade = mix(bFaceMinBrightness, 1.0, eased);
    float3 colA = texel1.xyz * aShade;
    float3 colB = texel2.xyz * bShade;
    float3 rgb = mix(colA, colB, float3(revealB));
    rgb = fast::clamp(rgb, float3(0.0), float3(1.0));
    float alpha = mix(texel1.w, texel2.w, revealB);
    return float4(rgb, alpha);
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
    float4 transitionColor = transition(param, param_1, param_2, buffer.tumblePower, in.vUv, buffer.ratio, buffer.edgeWidth, buffer.bFaceMinBrightness);
    float blendInFactor = smoothstep(0.0, 0.100000001490116119384765625, buffer.progress);
    float blendOutFactor = smoothstep(0.89999997615814208984375, 1.0, buffer.progress);
    float4 finalColor = mix(texel1, transitionColor, float4(blendInFactor));
    finalColor = mix(finalColor, texel2, float4(blendOutFactor));
    out.gl_FragColor = finalColor;
    return out;
}

