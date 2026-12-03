#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

struct buffer_t
{
    float u_gamma;
    float u_AngleY;
    float4 u_ScreenParams;
    float u_radius;
};

constant float4 _393 = {};

struct main0_out
{
    float4 gl_FragColor [[color(0)]];
};

struct main0_in
{
    float2 uv0 [[user(uv0)]];
    float4 v_bloomPara [[user(v_bloomPara)]];
};

fragment main0_out main0(main0_in in [[stage_in]], constant buffer_t& buffer, texture2d<float> u_InputTexY [[texture(0)]], sampler u_InputTexYSmplr [[sampler(0)]])
{
    main0_out out = {};
    float _178 = buffer.u_AngleY * 0.01745329238474369049072265625;
    float _217 = (in.v_bloomPara.y * buffer.u_radius) * 0.012500000186264514923095703125;
    float2 _257 = (float2(cos(_178), sin(_178)) / ((buffer.u_ScreenParams.xy * 720.0) / float2(fast::min(buffer.u_ScreenParams.x, buffer.u_ScreenParams.y)))) * 1.0;
    float4 _260 = u_InputTexY.sample(u_InputTexYSmplr, in.uv0);
    float4 _264 = float4(buffer.u_gamma);
    float4 _373;
    float4 _374;
    _374 = float4(1.0);
    _373 = float4(0.0);
    float4 _323;
    float4 _370;
    for (int _372 = 1; _372 <= 1000; _374 = _370, _373 = _323, _372++)
    {
        float _277 = float(_372);
        if (_277 > _217)
        {
            break;
        }
        float _313 = _277 / _217;
        float _367 = exp(((_313 * (-8.0)) * (_313 * 16.0)) * 0.0625);
        _323 = _373 + ((pow(u_InputTexY.sample(u_InputTexYSmplr, (in.uv0 + (_257 * _277))), _264) + pow(u_InputTexY.sample(u_InputTexYSmplr, (in.uv0 + (_257 * float(-_372)))), _264)) * _367);
        _370 = _393;
        _370.w = fma(_367, 2.0, _374.w);
    }
    out.gl_FragColor = pow((_373 + (pow(_260, _264) * 1.0)) / float4(_374.w), float4(1.0 / buffer.u_gamma));
    return out;
}

