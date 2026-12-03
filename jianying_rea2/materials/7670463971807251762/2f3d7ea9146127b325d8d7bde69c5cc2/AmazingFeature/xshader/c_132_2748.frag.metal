#pragma clang diagnostic ignored "-Wmissing-prototypes"

#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

struct buffer_t
{
    float ratio;
    float panDistance;
    float blurStrength;
    float edgeSoftness;
    float switchPoint;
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
float4 directionalBlurWithBase(texture2d<float> tex, sampler texSmplr, thread const float2& uv, thread const float2& dir, thread const float& radius, thread const float4& baseColor)
{
    float2 offset = dir * radius;
    float2 uvNeg = fast::clamp(uv - offset, float2(0.0), float2(1.0));
    float2 uvPos = fast::clamp(uv + offset, float2(0.0), float2(1.0));
    float4 cNeg = tex.sample(texSmplr, uvNeg);
    float4 cPos = tex.sample(texSmplr, uvPos);
    return ((baseColor * 0.5) + (cNeg * 0.25)) + (cPos * 0.25);
}

static inline __attribute__((always_inline))
float4 transition(thread const float4& texel1, thread const float4& texel2, thread const float& progress, constant float& ratio, constant float& panDistance, thread float2& vUv, texture2d<float> tDiffuse, sampler tDiffuseSmplr, texture2d<float> tDiffuse1, sampler tDiffuse1Smplr, constant float& blurStrength, constant float& edgeSoftness, constant float& switchPoint)
{
    float p = smoothstep(0.0, 1.0, progress);
    float whipEnvelope = sin(3.1415927410125732421875 * p);
    float aspectComp = mix(1.0, 1.0 / fast::max(ratio, 9.9999997473787516355514526367188e-05), 0.25);
    float pan = panDistance * aspectComp;
    float2 uvA = fast::clamp(vUv + float2(pan * p, 0.0), float2(0.0), float2(1.0));
    float2 uvB = fast::clamp(vUv - float2(pan * (1.0 - p), 0.0), float2(0.0), float2(1.0));
    float4 baseA = tDiffuse.sample(tDiffuseSmplr, uvA);
    float4 baseB = tDiffuse1.sample(tDiffuse1Smplr, uvB);
    float blurRadius = blurStrength * whipEnvelope;
    float2 blurDir = float2(1.0, 0.0);
    float2 param = uvA;
    float2 param_1 = blurDir;
    float param_2 = blurRadius;
    float4 param_3 = baseA;
    float4 blurA = directionalBlurWithBase(tDiffuse, tDiffuseSmplr, param, param_1, param_2, param_3);
    float2 param_4 = uvB;
    float2 param_5 = blurDir;
    float param_6 = blurRadius;
    float4 param_7 = baseB;
    float4 blurB = directionalBlurWithBase(tDiffuse1, tDiffuse1Smplr, param_4, param_5, param_6, param_7);
    float edge = fast::max(edgeSoftness, 9.9999997473787516355514526367188e-05);
    float mixAB = smoothstep(switchPoint - edge, switchPoint + edge, p);
    float4 result = mix(blurA, blurB, float4(mixAB));
    float4 _171 = result;
    float3 _175 = fast::clamp(_171.xyz, float3(0.0), float3(1.0));
    result.x = _175.x;
    result.y = _175.y;
    result.z = _175.z;
    return result;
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
    float4 transitionColor = transition(param, param_1, param_2, buffer.ratio, buffer.panDistance, in.vUv, tDiffuse, tDiffuseSmplr, tDiffuse1, tDiffuse1Smplr, buffer.blurStrength, buffer.edgeSoftness, buffer.switchPoint);
    float blendInFactor = smoothstep(0.0, 0.100000001490116119384765625, buffer.progress);
    float blendOutFactor = smoothstep(0.89999997615814208984375, 1.0, buffer.progress);
    float4 finalColor = mix(texel1, transitionColor, float4(blendInFactor));
    finalColor = mix(finalColor, texel2, float4(blendOutFactor));
    out.gl_FragColor = finalColor;
    return out;
}

