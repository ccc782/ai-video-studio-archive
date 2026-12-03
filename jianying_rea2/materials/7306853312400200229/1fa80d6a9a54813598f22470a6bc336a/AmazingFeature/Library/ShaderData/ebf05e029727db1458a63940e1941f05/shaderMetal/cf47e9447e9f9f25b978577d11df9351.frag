#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

struct buffer_t
{
    float4 u_ScreenParams;
    float u_Strength;
};

struct main0_out
{
    float4 gl_FragColor [[color(0)]];
};

struct main0_in
{
    float2 uv0 [[user(uv0)]];
};

fragment main0_out main0(main0_in in [[stage_in]], constant buffer_t& buffer, texture2d<float> u_InputTexture [[texture(0)]], sampler u_InputTextureSmplr [[sampler(0)]])
{
    main0_out out = {};
    float2 _53 = buffer.u_ScreenParams.xy / float2(fast::max(buffer.u_ScreenParams.x, buffer.u_ScreenParams.y));
    float2 _136;
    _136 = in.uv0;
    for (int _135 = 1; _135 < 16; )
    {
        float2 _73 = (_136 - float2(0.5)) * _53;
        float _78 = length(_73 * 2.0);
        _136 = ((_73 * pow(fma(_78, _78, 1.0), -pow(buffer.u_Strength * 0.00593749992549419403076171875, 3.0))) / _53) + float2(0.5);
        _135++;
        continue;
    }
    out.gl_FragColor = u_InputTexture.sample(u_InputTextureSmplr, _136) * (((step(0.0, _136.x) * step(_136.x, 1.0)) * step(0.0, _136.y)) * step(_136.y, 1.0));
    return out;
}

