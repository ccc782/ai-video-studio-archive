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

constant float4 _414 = {};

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
    float _190 = buffer.u_AngleY * 0.01745329238474369049072265625;
    float _218 = in.v_bloomPara.y * buffer.u_radius;
    float _220 = fast::max(_218 * 0.03125, 1.0);
    float _232 = (_218 * 0.125) / _220;
    float2 _278 = (float2(cos(_190), sin(_190)) / ((buffer.u_ScreenParams.xy * 720.0) / float2(fast::min(buffer.u_ScreenParams.x, buffer.u_ScreenParams.y)))) * _220;
    float4 _281 = u_InputTexY.sample(u_InputTexYSmplr, in.uv0);
    float4 _285 = float4(buffer.u_gamma);
    float4 _394;
    float4 _395;
    _395 = float4(1.0);
    _394 = float4(0.0);
    float4 _344;
    float4 _391;
    for (int _393 = 1; _393 <= 1000; _395 = _391, _394 = _344, _393++)
    {
        float _298 = float(_393);
        if (_298 > _232)
        {
            break;
        }
        float _334 = _298 / _232;
        float _388 = exp(((_334 * (-8.0)) * (_334 * 16.0)) * 0.0625);
        _344 = _394 + ((pow(u_InputTexY.sample(u_InputTexYSmplr, (in.uv0 + (_278 * _298))), _285) + pow(u_InputTexY.sample(u_InputTexYSmplr, (in.uv0 + (_278 * float(-_393)))), _285)) * _388);
        _391 = _414;
        _391.w = fma(_388, 2.0, _395.w);
    }
    out.gl_FragColor = pow((_394 + (pow(_281, _285) * 1.0)) / float4(_395.w), float4(1.0 / buffer.u_gamma));
    return out;
}

