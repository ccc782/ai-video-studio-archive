#pragma clang diagnostic ignored "-Wmissing-prototypes"

#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

struct buffer_t
{
    float panDirection;
    float panAmount;
    float blurStrength;
    float dividerTilt;
    float ratio;
    float edgeSoftness;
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
float4 transition(thread const float4& texel1, thread const float4& texel2, thread const float& progress, constant float& panDirection, constant float& panAmount, constant float& blurStrength, thread float2& vUv, texture2d<float> tDiffuse, sampler tDiffuseSmplr, texture2d<float> tDiffuse1, sampler tDiffuse1Smplr, constant float& dividerTilt, constant float& ratio, constant float& edgeSoftness)
{
    float p = fast::clamp(progress, 0.0, 1.0);
    float e = (p * p) * (3.0 - (2.0 * p));
    float peak = (4.0 * e) * (1.0 - e);
    float sgn = (panDirection < 0.0) ? (-1.0) : 1.0;
    float shiftA = ((-sgn) * e) * panAmount;
    float shiftB = (sgn * (1.0 - e)) * panAmount;
    float blur = (0.0599999986588954925537109375 * blurStrength) * peak;
    float2 uvA = fast::clamp(vUv + float2(shiftA, 0.0), float2(0.0), float2(1.0));
    float2 uvB = fast::clamp(vUv + float2(shiftB, 0.0), float2(0.0), float2(1.0));
    float2 blurOffset = float2(blur, 0.0);
    float4 aC = tDiffuse.sample(tDiffuseSmplr, uvA);
    float4 aP = tDiffuse.sample(tDiffuseSmplr, fast::clamp(uvA + blurOffset, float2(0.0), float2(1.0)));
    float4 aN = tDiffuse.sample(tDiffuseSmplr, fast::clamp(uvA - blurOffset, float2(0.0), float2(1.0)));
    float4 blurredA = ((aC * 0.5) + (aP * 0.25)) + (aN * 0.25);
    float4 bC = tDiffuse1.sample(tDiffuse1Smplr, uvB);
    float4 bP = tDiffuse1.sample(tDiffuse1Smplr, fast::clamp(uvB + blurOffset, float2(0.0), float2(1.0)));
    float4 bN = tDiffuse1.sample(tDiffuse1Smplr, fast::clamp(uvB - blurOffset, float2(0.0), float2(1.0)));
    float4 blurredB = ((bC * 0.5) + (bP * 0.25)) + (bN * 0.25);
    float coord = mix(1.0 - vUv.x, vUv.x, step(0.0, sgn));
    float split = ((-0.20000000298023223876953125) + (1.39999997615814208984375 * e)) + ((vUv.y - 0.5) * (dividerTilt / fast::max(ratio, 9.9999997473787516355514526367188e-05)));
    float soft = edgeSoftness + (0.07999999821186065673828125 * peak);
    float mask = 1.0 - smoothstep(split - soft, split + soft, coord);
    return mix(blurredA, blurredB, float4(mask));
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
    float4 transitionColor = transition(param, param_1, param_2, buffer.panDirection, buffer.panAmount, buffer.blurStrength, in.vUv, tDiffuse, tDiffuseSmplr, tDiffuse1, tDiffuse1Smplr, buffer.dividerTilt, buffer.ratio, buffer.edgeSoftness);
    float blendInFactor = smoothstep(0.0, 0.100000001490116119384765625, buffer.progress);
    float blendOutFactor = smoothstep(0.89999997615814208984375, 1.0, buffer.progress);
    float4 finalColor = mix(texel1, transitionColor, float4(blendInFactor));
    finalColor = mix(finalColor, texel2, float4(blendOutFactor));
    out.gl_FragColor = finalColor;
    return out;
}

