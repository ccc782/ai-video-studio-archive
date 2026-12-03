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

fragment main0_out main0(main0_in in [[stage_in]], constant buffer_t& buffer, texture2d<float> u_inputTex [[texture(0)]], sampler u_inputTexSmplr [[sampler(0)]])
{
    main0_out out = {};
    float2 param = in.uv0;
    out.gl_FragColor = GaussianBlur(u_inputTex, u_inputTexSmplr, param, buffer.u_texelStep);
    return out;
}

