#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

struct buffer_t
{
    float u_radius;
    float u_gamma;
    float u_AngleY;
    float4 u_ScreenParams;
};

constant float4 _417 = {};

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
    float _191 = buffer.u_AngleY * 0.01745329238474369049072265625;
    float _219 = in.v_bloomPara.y * buffer.u_radius;
    float _222 = fast::max(fast::min(_219 * 0.015625, 2.0), 1.0);
    float _234 = (_219 * 0.0625) / _222;
    float2 _281 = (float2(cos(_191), sin(_191)) / ((buffer.u_ScreenParams.xy * 720.0) / float2(fast::min(buffer.u_ScreenParams.x, buffer.u_ScreenParams.y)))) * _222;
    float4 _284 = u_InputTexY.sample(u_InputTexYSmplr, in.uv0);
    float4 _288 = float4(buffer.u_gamma);
    float4 _397;
    float4 _398;
    _398 = float4(1.0);
    _397 = float4(0.0);
    float4 _347;
    float4 _394;
    for (int _396 = 1; _396 <= 1000; _398 = _394, _397 = _347, _396++)
    {
        float _301 = float(_396);
        if (_301 > _234)
        {
            break;
        }
        float _337 = _301 / _234;
        float _391 = exp(((_337 * (-8.0)) * (_337 * 16.0)) * 0.0625);
        _347 = _397 + ((pow(u_InputTexY.sample(u_InputTexYSmplr, (in.uv0 + (_281 * _301))), _288) + pow(u_InputTexY.sample(u_InputTexYSmplr, (in.uv0 + (_281 * float(-_396)))), _288)) * _391);
        _394 = _417;
        _394.w = fma(_391, 2.0, _398.w);
    }
    out.gl_FragColor = pow((_397 + (pow(_284, _288) * 1.0)) / float4(_398.w), float4(1.0 / buffer.u_gamma));
    return out;
}

