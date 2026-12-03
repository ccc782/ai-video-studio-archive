#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

struct buffer_t
{
    float u_Angle;
    float2 u_ScreenParams;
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

fragment main0_out main0(main0_in in [[stage_in]], constant buffer_t& buffer, texture2d<float> u_RT2 [[texture(0)]], sampler u_RT2Smplr [[sampler(0)]])
{
    main0_out out = {};
    float _150 = buffer.u_Angle * 0.01745329238474369049072265625;
    float2 _176 = float2(-sin(_150), cos(_150)) / ((float2(1080.0) * buffer.u_ScreenParams) / float2(fast::min(buffer.u_ScreenParams.x, buffer.u_ScreenParams.y)));
    float4 _304;
    float _305;
    _305 = 0.099734999239444732666015625;
    _304 = u_RT2.sample(u_RT2Smplr, in.uv0) * 0.099734999239444732666015625;
    float4 _261;
    float _265;
    for (int _303 = 1; _303 <= 30; _305 = _265, _304 = _261, _303++)
    {
        if (_303 > int(buffer.u_Strength * 0.25))
        {
            break;
        }
        float _228 = float(_303);
        float2 _231 = (_176 * _228) * 4.0;
        float _243 = _228 / buffer.u_Strength;
        float _299 = exp(((_243 * (-10.0)) * (_243 * 20.0)) * 0.0625);
        float _302 = _299 * 0.099734999239444732666015625;
        _261 = _304 + ((u_RT2.sample(u_RT2Smplr, (in.uv0 - _231)) * _302) + (u_RT2.sample(u_RT2Smplr, (in.uv0 + _231)) * _302));
        _265 = fma(_299, 0.19946999847888946533203125, _305);
    }
    out.gl_FragColor = _304 / float4(_305);
    return out;
}

