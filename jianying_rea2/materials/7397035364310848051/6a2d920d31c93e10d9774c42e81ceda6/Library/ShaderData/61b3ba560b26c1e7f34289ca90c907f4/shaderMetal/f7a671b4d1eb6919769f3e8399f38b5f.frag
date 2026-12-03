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

constant float4 _419 = {};

struct main0_out
{
    float4 gl_FragColor [[color(0)]];
};

struct main0_in
{
    float2 uv0 [[user(uv0)]];
    float4 v_bloomPara [[user(v_bloomPara)]];
};

fragment main0_out main0(main0_in in [[stage_in]], constant buffer_t& buffer, texture2d<float> u_InputTex3 [[texture(0)]], sampler u_InputTex3Smplr [[sampler(0)]])
{
    main0_out out = {};
    float _191 = buffer.u_AngleX * 0.01745329238474369049072265625;
    float _219 = in.v_bloomPara.y * buffer.u_radius;
    float _222 = fast::max(fast::min(_219 * 0.0078125, 2.0), 1.0);
    float _235 = (_219 * 0.037500001490116119384765625) / _222;
    float2 _282 = (float2(cos(_191), sin(_191)) / ((buffer.u_ScreenParams.xy * 720.0) / float2(fast::min(buffer.u_ScreenParams.x, buffer.u_ScreenParams.y)))) * _222;
    float4 _285 = u_InputTex3.sample(u_InputTex3Smplr, in.uv0);
    float4 _289 = float4(buffer.u_gamma);
    float4 _398;
    float4 _399;
    _399 = float4(1.0);
    _398 = float4(0.0);
    float4 _348;
    float4 _395;
    for (int _397 = 1; _397 <= 1000; _399 = _395, _398 = _348, _397++)
    {
        float _302 = float(_397);
        if (_302 > _235)
        {
            break;
        }
        float _338 = _302 / _235;
        float _392 = exp(((_338 * (-8.0)) * (_338 * 16.0)) * 0.0625);
        _348 = _398 + ((pow(u_InputTex3.sample(u_InputTex3Smplr, (in.uv0 + (_282 * _302))), _289) + pow(u_InputTex3.sample(u_InputTex3Smplr, (in.uv0 + (_282 * float(-_397)))), _289)) * _392);
        _395 = _419;
        _395.w = fma(_392, 2.0, _399.w);
    }
    out.gl_FragColor = pow((_398 + (pow(_285, _289) * 1.0)) / float4(_399.w), float4(1.0 / buffer.u_gamma));
    return out;
}

