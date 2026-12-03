#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

struct buffer_t
{
    float u_radius;
    float u_gamma;
    float u_AngleX;
    float4 u_ScreenParams;
};

constant float4 _412 = {};

struct main0_out
{
    float4 gl_FragColor [[color(0)]];
};

struct main0_in
{
    float2 uv0 [[user(uv0)]];
    float4 v_bloomPara [[user(v_bloomPara)]];
};

fragment main0_out main0(main0_in in [[stage_in]], constant buffer_t& buffer, texture2d<float> u_InputTex6 [[texture(0)]], sampler u_InputTex6Smplr [[sampler(0)]])
{
    main0_out out = {};
    float _189 = buffer.u_AngleX * 0.01745329238474369049072265625;
    float _217 = in.v_bloomPara.y * buffer.u_radius;
    float _219 = fast::max(_217 * 0.0625, 1.0);
    float _231 = (_217 * 0.25) / _219;
    float2 _277 = (float2(cos(_189), sin(_189)) / ((buffer.u_ScreenParams.xy * 720.0) / float2(fast::min(buffer.u_ScreenParams.x, buffer.u_ScreenParams.y)))) * _219;
    float4 _280 = u_InputTex6.sample(u_InputTex6Smplr, in.uv0);
    float4 _284 = float4(buffer.u_gamma);
    float4 _393;
    float4 _394;
    _394 = float4(1.0);
    _393 = float4(0.0);
    float4 _343;
    float4 _390;
    for (int _392 = 1; _392 <= 1000; _394 = _390, _393 = _343, _392++)
    {
        float _297 = float(_392);
        if (_297 > _231)
        {
            break;
        }
        float _333 = _297 / _231;
        float _387 = exp(((_333 * (-8.0)) * (_333 * 16.0)) * 0.0625);
        _343 = _393 + ((pow(u_InputTex6.sample(u_InputTex6Smplr, (in.uv0 + (_277 * _297))), _284) + pow(u_InputTex6.sample(u_InputTex6Smplr, (in.uv0 + (_277 * float(-_392)))), _284)) * _387);
        _390 = _412;
        _390.w = fma(_387, 2.0, _394.w);
    }
    out.gl_FragColor = pow((_393 + (pow(_280, _284) * 1.0)) / float4(_394.w), float4(1.0 / buffer.u_gamma));
    return out;
}

