#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

struct buffer_t
{
    float u_Steps;
    float u_Sample;
    float u_Angle;
    float4 u_ScreenParams;
};

struct main0_out
{
    float4 gl_FragColor [[color(0)]];
};

struct main0_in
{
    float2 uv0 [[user(uv0)]];
};

fragment main0_out main0(main0_in in [[stage_in]], constant buffer_t& buffer, texture2d<float> u_InputTex [[texture(0)]], sampler u_InputTexSmplr [[sampler(0)]])
{
    main0_out out = {};
    float _177 = buffer.u_Angle * 0.01745329238474369049072265625;
    float2 _240 = (float2(cos(_177), sin(_177)) / ((buffer.u_ScreenParams.xy * 720.0) / float2(fast::min(buffer.u_ScreenParams.x, buffer.u_ScreenParams.y)))) * buffer.u_Steps;
    float4 _243 = u_InputTex.sample(u_InputTexSmplr, in.uv0);
    float4 _357;
    float _358;
    _358 = 0.099734999239444732666015625;
    _357 = float4(0.0);
    float4 _304;
    float _308;
    for (int _356 = 1; _356 <= 1024; _358 = _308, _357 = _304, _356++)
    {
        float _258 = float(_356);
        if (_258 > buffer.u_Sample)
        {
            break;
        }
        float _285 = _258 / buffer.u_Sample;
        float _352 = exp(((_285 * (-7.5)) * (_285 * 15.0)) * 0.0625);
        float _355 = _352 * 0.099734999239444732666015625;
        _304 = (_357 + (pow(u_InputTex.sample(u_InputTexSmplr, (in.uv0 + (_240 * _258))), float4(2.2000000476837158203125)) * _355)) + (pow(u_InputTex.sample(u_InputTexSmplr, (in.uv0 + (_240 * float(-_356)))), float4(2.2000000476837158203125)) * _355);
        _308 = fma(_352, 0.19946999847888946533203125, _358);
    }
    out.gl_FragColor = fast::clamp(pow((_357 + (pow(_243, float4(2.2000000476837158203125)) * 0.099734999239444732666015625)) / float4(_358), float4(0.454545438289642333984375)), float4(0.0), float4(1.0));
    return out;
}

