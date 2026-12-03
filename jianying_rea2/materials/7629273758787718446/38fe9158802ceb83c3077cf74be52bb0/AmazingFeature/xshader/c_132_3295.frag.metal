#pragma clang diagnostic ignored "-Wmissing-prototypes"

#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

struct buffer_t
{
    float flashThreshold;
    float maxZoom;
    float blurStrength;
    float ratio;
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
float4 transition(thread const float4& texel1, thread const float4& texel2, thread const float& progress, constant float& flashThreshold, constant float& maxZoom, constant float& blurStrength, thread float2& vUv, constant float& ratio, texture2d<float> tDiffuse, sampler tDiffuseSmplr, texture2d<float> tDiffuse1, sampler tDiffuse1Smplr)
{
    float flashMin = 0.5 - (flashThreshold * 0.5);
    float flashMax = 0.5 + (flashThreshold * 0.5);
    if ((progress >= flashMin) && (progress <= flashMax))
    {
        float flashAlpha = smoothstep(flashMin, 0.5, progress) * (1.0 - smoothstep(0.5, flashMax, progress));
        return mix(select(texel2, texel1, bool4(progress < 0.5)), float4(1.0), float4(flashAlpha));
    }
    float2 center = float2(0.5);
    if (progress < 0.5)
    {
        float phase = progress * 2.0;
        float zoom = 1.0 + ((maxZoom - 1.0) * phase);
        float blur = blurStrength * phase;
        float2 uv = vUv - center;
        uv.x *= ratio;
        float2 radialDir = fast::normalize(uv);
        uv /= float2(zoom);
        uv.x /= ratio;
        uv += center;
        float4 sum = float4(0.0);
        for (int i = 0; i < 5; i++)
        {
            float offset = (float(i) / 4.0) * blur;
            float2 sampleUv = fast::clamp(uv + (radialDir * offset), float2(0.0), float2(1.0));
            sum += tDiffuse.sample(tDiffuseSmplr, sampleUv);
        }
        return sum / float4(5.0);
    }
    else
    {
        float phase_1 = (progress - 0.5) * 2.0;
        float zoom_1 = maxZoom - ((maxZoom - 1.0) * phase_1);
        float blur_1 = blurStrength * (1.0 - phase_1);
        float2 uv_1 = vUv - center;
        uv_1.x *= ratio;
        float2 radialDir_1 = fast::normalize(uv_1);
        uv_1 /= float2(zoom_1);
        uv_1.x /= ratio;
        uv_1 += center;
        float4 sum_1 = float4(0.0);
        for (int i_1 = 0; i_1 < 5; i_1++)
        {
            float offset_1 = (float(i_1) / 4.0) * blur_1;
            float2 sampleUv_1 = fast::clamp(uv_1 + (radialDir_1 * offset_1), float2(0.0), float2(1.0));
            sum_1 += tDiffuse1.sample(tDiffuse1Smplr, sampleUv_1);
        }
        return sum_1 / float4(5.0);
    }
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
    float4 transitionColor = transition(param, param_1, param_2, buffer.flashThreshold, buffer.maxZoom, buffer.blurStrength, in.vUv, buffer.ratio, tDiffuse, tDiffuseSmplr, tDiffuse1, tDiffuse1Smplr);
    float blendInFactor = smoothstep(0.0, 0.100000001490116119384765625, buffer.progress);
    float blendOutFactor = smoothstep(0.89999997615814208984375, 1.0, buffer.progress);
    float4 finalColor = mix(texel1, transitionColor, float4(blendInFactor));
    finalColor = mix(finalColor, texel2, float4(blendOutFactor));
    out.gl_FragColor = finalColor;
    return out;
}

