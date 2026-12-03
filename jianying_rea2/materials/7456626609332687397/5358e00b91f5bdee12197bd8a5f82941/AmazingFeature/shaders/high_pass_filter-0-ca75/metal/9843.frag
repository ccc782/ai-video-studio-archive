#pragma clang diagnostic ignored "-Wmissing-prototypes"

#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

struct buffer_t
{
    float2 u_texelStep;
};

struct main0_out
{
    float4 gl_FragColor [[color(0)]];
};

struct main0_in
{
    float2 uv0 [[user(uv0)]];
};

static inline __attribute__((always_inline))
float4 GaussianBlur(texture2d<float> tex, sampler texSmplr, thread const float2& uv, constant float2& u_texelStep)
{
    float4 sumColor = float4(0.0);
    float sumWeight = 0.0;
    float2 uv_offset = float2(1.0 * u_texelStep.x, 1.0 * u_texelStep.y);
    float2 sampleUV1 = uv + uv_offset;
    float2 sampleUV2 = uv - uv_offset;
    sumColor = (tex.sample(texSmplr, uv) + (tex.sample(texSmplr, sampleUV1) * 0.306225955486297607421875)) + (tex.sample(texSmplr, sampleUV2) * 0.306225955486297607421875);
    sumWeight = 1.61245191097259521484375;
    return sumColor / float4(sumWeight);
}

static inline __attribute__((always_inline))
float4 highPassFilter(thread const float4& oriColor, texture2d<float> inputTex, sampler inputTexSmplr, constant float2& u_texelStep, thread float2& uv0)
{
    float2 param = uv0;
    float4 blurredColor = GaussianBlur(inputTex, inputTexSmplr, param, u_texelStep);
    return float4(fast::clamp((oriColor - blurredColor) + float4(0.5), float4(0.0), float4(1.0)));
}

static inline __attribute__((always_inline))
float4 LinearLightBlend(thread const float4& a, thread const float4& b)
{
    return (b + (a * 2.0)) - float4(1.0);
}

fragment main0_out main0(main0_in in [[stage_in]], constant buffer_t& buffer, texture2d<float> u_oriTex [[texture(0)]], texture2d<float> u_inputTex [[texture(1)]], texture2d<float> u_medianTex [[texture(2)]], sampler u_oriTexSmplr [[sampler(0)]], sampler u_inputTexSmplr [[sampler(1)]], sampler u_medianTexSmplr [[sampler(2)]])
{
    main0_out out = {};
    float4 oriColor = u_oriTex.sample(u_oriTexSmplr, in.uv0);
    float4 param = oriColor;
    float4 highPassColor = highPassFilter(param, u_inputTex, u_inputTexSmplr, buffer.u_texelStep, in.uv0);
    float4 medianColor = u_medianTex.sample(u_medianTexSmplr, in.uv0);
    float4 param_1 = highPassColor;
    float4 param_2 = medianColor;
    float4 blendColor = LinearLightBlend(param_1, param_2);
    out.gl_FragColor = blendColor;
    return out;
}

