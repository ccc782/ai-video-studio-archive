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
float3 Smooth(thread const float4& oriColor, thread const float& intensity, texture2d<float> u_highPassTex, sampler u_highPassTexSmplr, thread float2& uv1, texture2d<float> u_faceExtraMaskTex, sampler u_faceExtraMaskTexSmplr, texture2d<float> u_blurTex, sampler u_blurTexSmplr)
{
    float4 highPassColor = u_highPassTex.sample(u_highPassTexSmplr, uv1);
    float4 faceMask = u_faceExtraMaskTex.sample(u_faceExtraMaskTexSmplr, uv1);
    float4 blurColor = u_blurTex.sample(u_blurTexSmplr, uv1);
    float3 meanColor = blurColor.xyz;
    float3 finalColor = mix(oriColor.xyz, highPassColor.xyz, float3(intensity * faceMask.y));
    return finalColor;
}

fragment main0_out main0(main0_in in [[stage_in]], constant buffer_t& buffer, texture2d<float> u_highPassTex [[texture(0)]], texture2d<float> u_faceExtraMaskTex [[texture(1)]], texture2d<float> u_blurTex [[texture(2)]], texture2d<float> uInputTexture [[texture(3)]], texture2d<float> uExpendFaceTexture [[texture(4)]], texture2d<float> uCurrentStrokeTexture [[texture(5)]], texture2d<float> uHistoryStrokeTexure [[texture(6)]], sampler u_highPassTexSmplr [[sampler(0)]], sampler u_faceExtraMaskTexSmplr [[sampler(1)]], sampler u_blurTexSmplr [[sampler(2)]], sampler uInputTextureSmplr [[sampler(3)]], sampler uExpendFaceTextureSmplr [[sampler(4)]], sampler uCurrentStrokeTextureSmplr [[sampler(5)]], sampler uHistoryStrokeTexureSmplr [[sampler(6)]])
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
        float3 finalColor = Smooth(param, param_1, u_highPassTex, u_highPassTexSmplr, in.uv1, u_faceExtraMaskTex, u_faceExtraMaskTexSmplr, u_blurTex, u_blurTexSmplr);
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

