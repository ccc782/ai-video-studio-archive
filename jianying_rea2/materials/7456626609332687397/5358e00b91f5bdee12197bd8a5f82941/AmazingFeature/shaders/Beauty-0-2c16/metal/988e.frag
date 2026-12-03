#pragma clang diagnostic ignored "-Wmissing-prototypes"

#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

struct buffer_t
{
    float uPhase;
    int uUseRT;
    int uFlipX;
    float u_intensity;
    int brushMode;
};

struct main0_out
{
    float4 gl_FragColor [[color(0)]];
};

struct main0_in
{
    float2 uv0 [[user(uv0)]];
    float2 uv1 [[user(uv1)]];
};

static inline __attribute__((always_inline))
float3 AcneRemove(thread const float4& oriColor, thread const float& intensity, texture2d<float> uAcneRemovalTex, sampler uAcneRemovalTexSmplr, thread float2& uv1, texture2d<float> uFaceMaskRT, sampler uFaceMaskRTSmplr)
{
    float4 acneRemovalColor = uAcneRemovalTex.sample(uAcneRemovalTexSmplr, uv1);
    float faceMask = uFaceMaskRT.sample(uFaceMaskRTSmplr, uv1).y;
    float4 outColor = mix(oriColor, acneRemovalColor, float4(intensity * faceMask));
    return outColor.xyz;
}

fragment main0_out main0(main0_in in [[stage_in]], constant buffer_t& buffer, texture2d<float> uAcneRemovalTex [[texture(0)]], texture2d<float> uFaceMaskRT [[texture(1)]], texture2d<float> uInputTexture [[texture(2)]], texture2d<float> uExpendFaceTexture [[texture(3)]], texture2d<float> uCurrentStrokeTexture [[texture(4)]], texture2d<float> uHistoryStrokeTexure [[texture(5)]], sampler uAcneRemovalTexSmplr [[sampler(0)]], sampler uFaceMaskRTSmplr [[sampler(1)]], sampler uInputTextureSmplr [[sampler(2)]], sampler uExpendFaceTextureSmplr [[sampler(3)]], sampler uCurrentStrokeTextureSmplr [[sampler(4)]], sampler uHistoryStrokeTexureSmplr [[sampler(5)]])
{
    main0_out out = {};
    if (buffer.uPhase > 1.5)
    {
        float4 inputColor = uInputTexture.sample(uInputTextureSmplr, in.uv1);
        float2 historyUV = float2(in.uv0.x, in.uv0.y);
        if (buffer.uUseRT == 1)
        {
            historyUV = float2(in.uv0.x, 1.0 - in.uv0.y);
        }
        if (buffer.uFlipX == 1)
        {
            historyUV = float2(1.0 - historyUV.x, historyUV.y);
        }
        float4 phase1Color = uExpendFaceTexture.sample(uExpendFaceTextureSmplr, historyUV);
        float brushIntensity = phase1Color.x;
        float intensity = fast::clamp(buffer.u_intensity, 0.0, 1.0);
        float4 param = inputColor;
        float param_1 = brushIntensity * intensity;
        float3 finalColor = AcneRemove(param, param_1, uAcneRemovalTex, uAcneRemovalTexSmplr, in.uv1, uFaceMaskRT, uFaceMaskRTSmplr);
        float4 historyColor = float4(finalColor, inputColor.w);
        out.gl_FragColor = historyColor;
    }
    else
    {
        if (buffer.uPhase > 0.5)
        {
            float2 currentStrokeUv = in.uv1;
            if (buffer.uFlipX == 1)
            {
                currentStrokeUv = float2(1.0 - currentStrokeUv.x, currentStrokeUv.y);
            }
            float4 currentStokeColor = uCurrentStrokeTexture.sample(uCurrentStrokeTextureSmplr, currentStrokeUv);
            float2 historyUV_1 = float2(in.uv0.x, in.uv0.y);
            if (buffer.uUseRT == 1)
            {
                historyUV_1 = float2(in.uv0.x, 1.0 - in.uv0.y);
            }
            float4 historyStokeColor = uHistoryStrokeTexure.sample(uHistoryStrokeTexureSmplr, historyUV_1);
            float alpha = historyStokeColor.x;
            if (currentStokeColor.w > 0.001000000047497451305389404296875)
            {
                if (buffer.brushMode == 1)
                {
                    alpha = 0.0;
                }
                else
                {
                    alpha = fast::clamp(alpha + 0.100000001490116119384765625, 0.800000011920928955078125, 1.0);
                }
            }
            out.gl_FragColor = float4(alpha, 0.0, 0.0, 1.0);
        }
        else
        {
            out.gl_FragColor = float4(0.0, 1.0, 0.0, 1.0);
        }
    }
    return out;
}

