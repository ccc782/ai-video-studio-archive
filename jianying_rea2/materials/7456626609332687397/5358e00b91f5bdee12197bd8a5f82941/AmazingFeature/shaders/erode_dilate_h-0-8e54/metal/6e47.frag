#pragma clang diagnostic ignored "-Wmissing-prototypes"

#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

struct buffer_t
{
    float2 u_ScreenSize;
    float u_kernelSize;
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
float getColor(texture2d<float> tex, sampler texSmplr, thread const float2& coord)
{
    float4 color = tex.sample(texSmplr, coord);
    return color.x;
}

fragment main0_out main0(main0_in in [[stage_in]], constant buffer_t& buffer, texture2d<float> u_inputTex [[texture(0)]], sampler u_inputTexSmplr [[sampler(0)]])
{
    main0_out out = {};
    float2 mySize = (buffer.u_ScreenSize / float2(fast::min(buffer.u_ScreenSize.x, buffer.u_ScreenSize.y))) * 240.0;
    float2 unit = float2(abs(buffer.u_kernelSize) / 15.0) / mySize;
    float4 color = u_inputTex.sample(u_inputTexSmplr, in.uv0);
    float2 param = in.uv0;
    float res = getColor(u_inputTex, u_inputTexSmplr, param);
    float resMax = res;
    float resMin = res;
    float ori = res;
    for (float i = 1.0; i <= 15.0; i += 1.0)
    {
        float2 param_1 = in.uv0 + float2(i * unit.x, 0.0);
        float tmp = getColor(u_inputTex, u_inputTexSmplr, param_1);
        resMax = fast::max(resMax, tmp);
        resMin = fast::min(resMin, tmp);
        float2 param_2 = in.uv0 + float2((-i) * unit.x, 0.0);
        tmp = getColor(u_inputTex, u_inputTexSmplr, param_2);
        resMax = fast::max(resMax, tmp);
        resMin = fast::min(resMin, tmp);
    }
    out.gl_FragColor = float4(resMax, resMin, ori, 1.0);
    return out;
}

