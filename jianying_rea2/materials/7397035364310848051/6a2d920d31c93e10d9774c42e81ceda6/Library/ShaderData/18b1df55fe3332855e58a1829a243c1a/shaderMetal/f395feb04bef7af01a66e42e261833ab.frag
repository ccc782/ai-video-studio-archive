#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

struct buffer_t
{
    float u_gamma;
    float u_AngleX;
    float4 u_ScreenParams;
    float u_radius;
};

constant float4 _578 = {};

struct main0_out
{
    float4 gl_FragColor [[color(0)]];
};

struct main0_in
{
    float4 v_bloomPara [[user(v_bloomPara)]];
    float2 v_local_uv [[user(v_local_uv)]];
    float2 v_screen_uv [[user(v_screen_uv)]];
    float2 m [[user(m)]];
    float2 n [[user(n)]];
};

fragment main0_out main0(main0_in in [[stage_in]], constant buffer_t& buffer, texture2d<float> _MainTex [[texture(0)]], sampler _MainTexSmplr [[sampler(0)]])
{
    main0_out out = {};
    float2 _327 = (in.m + in.n) / (in.v_screen_uv * 2.0);
    float2 _335 = (in.m - in.n) / ((float2(1.0) - in.v_screen_uv) * 2.0);
    float _337 = _327.x;
    float _339 = _335.x;
    float _342 = _327.y;
    float _344 = _335.y;
    float2 _381 = (float2(fma(-(_337 + _339), 0.5, in.v_local_uv.x) / ((_337 - _339) * 0.5), fma(_342 + _344, 0.5, in.v_local_uv.y) / ((_342 - _344) * 0.5)) * 0.5) + float2(0.5);
    float2 _547 = _381;
    _547.y = 1.0 - _381.y;
    float _265 = buffer.u_AngleX * 0.01745329238474369049072265625;
    float _300 = (in.v_bloomPara.y * buffer.u_radius) * 0.012500000186264514923095703125;
    float2 _414 = (float2(cos(_265), sin(_265)) / ((buffer.u_ScreenParams.xy * 720.0) / float2(fast::min(buffer.u_ScreenParams.x, buffer.u_ScreenParams.y)))) * 1.0;
    float4 _417 = _MainTex.sample(_MainTexSmplr, _547);
    float4 _421 = float4(buffer.u_gamma);
    float4 _553;
    float4 _554;
    _554 = float4(1.0);
    _553 = float4(0.0);
    float4 _480;
    float4 _550;
    for (int _552 = 1; _552 <= 1000; _554 = _550, _553 = _480, _552++)
    {
        float _434 = float(_552);
        if (_434 > _300)
        {
            break;
        }
        float _470 = _434 / _300;
        float _524 = exp(((_470 * (-8.0)) * (_470 * 16.0)) * 0.0625);
        _480 = _553 + ((pow(_MainTex.sample(_MainTexSmplr, (_547 + (_414 * _434))), _421) + pow(_MainTex.sample(_MainTexSmplr, (_547 + (_414 * float(-_552)))), _421)) * _524);
        _550 = _578;
        _550.w = fma(_524, 2.0, _554.w);
    }
    out.gl_FragColor = pow((_553 + (pow(_417, _421) * 1.0)) / float4(_554.w), float4(1.0 / buffer.u_gamma));
    return out;
}

