#pragma clang diagnostic ignored "-Wmissing-prototypes"

#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

struct buffer_t
{
    float jitterStrength;
    float ratio;
    float aberrationStrength;
    float strobeFreq;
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
float rand(thread const float2& co)
{
    return fract(sin(dot(co, float2(12.98980045318603515625, 78.233001708984375))) * 43758.546875);
}

static inline __attribute__((always_inline))
float4 transition(thread const float4& texel1, thread const float4& texel2, thread const float& progress, thread float2& vUv, constant float& jitterStrength, constant float& ratio, constant float& aberrationStrength, constant float& strobeFreq, texture2d<float> tDiffuse, sampler tDiffuseSmplr, texture2d<float> tDiffuse1, sampler tDiffuse1Smplr)
{
    float jitterFactor = smoothstep(0.0, 0.300000011920928955078125, progress) * (1.0 - smoothstep(0.699999988079071044921875, 1.0, progress));
    float2 param = float2(progress * 100.0, vUv.y);
    float offsetX = ((((rand(param) - 0.5) * 2.0) * jitterStrength) * jitterFactor) / ratio;
    float2 param_1 = float2(vUv.x, progress * 100.0);
    float offsetY = (((rand(param_1) - 0.5) * 2.0) * jitterStrength) * jitterFactor;
    float2 offset = float2(offsetX, offsetY);
    float aberrationOffset = aberrationStrength * jitterFactor;
    float stepId = floor(progress * strobeFreq);
    float2 param_2 = float2(stepId, stepId);
    float strobeOn = float(rand(param_2) > 0.5);
    float r1 = tDiffuse.sample(tDiffuseSmplr, ((vUv + offset) + float2(aberrationOffset, 0.0))).x;
    float g1 = tDiffuse.sample(tDiffuseSmplr, (vUv + offset)).y;
    float b1 = tDiffuse.sample(tDiffuseSmplr, ((vUv + offset) - float2(aberrationOffset, 0.0))).z;
    float4 color1 = float4(r1, g1, b1, 1.0);
    float r2 = tDiffuse1.sample(tDiffuse1Smplr, ((vUv + offset) + float2(aberrationOffset, 0.0))).x;
    float g2 = tDiffuse1.sample(tDiffuse1Smplr, (vUv + offset)).y;
    float b2 = tDiffuse1.sample(tDiffuse1Smplr, ((vUv + offset) - float2(aberrationOffset, 0.0))).z;
    float4 color2 = float4(r2, g2, b2, 1.0);
    float mixFactor = fast::clamp(progress + ((strobeOn * 0.300000011920928955078125) * (1.0 - (2.0 * abs(progress - 0.5)))), 0.0, 1.0);
    float trailAlpha = (0.20000000298023223876953125 * jitterFactor) * fract(progress * 10.0);
    float4 trailColor = mix(texel1, texel2, float4(progress)) * trailAlpha;
    float4 finalColor = mix(color1, color2, float4(mixFactor)) + trailColor;
    return fast::clamp(finalColor, float4(0.0), float4(1.0));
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
    float4 transitionColor = transition(param, param_1, param_2, in.vUv, buffer.jitterStrength, buffer.ratio, buffer.aberrationStrength, buffer.strobeFreq, tDiffuse, tDiffuseSmplr, tDiffuse1, tDiffuse1Smplr);
    float blendInFactor = smoothstep(0.0, 0.100000001490116119384765625, buffer.progress);
    float blendOutFactor = smoothstep(0.89999997615814208984375, 1.0, buffer.progress);
    float4 finalColor = mix(texel1, transitionColor, float4(blendInFactor));
    finalColor = mix(finalColor, texel2, float4(blendOutFactor));
    out.gl_FragColor = finalColor;
    return out;
}

