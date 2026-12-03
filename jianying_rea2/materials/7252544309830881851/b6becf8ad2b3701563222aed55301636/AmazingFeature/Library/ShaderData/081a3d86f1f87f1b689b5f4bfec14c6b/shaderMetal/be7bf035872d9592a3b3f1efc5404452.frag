#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

struct buffer_t
{
    float2 u_screen_size;
    float2 u_center;
    float u_radian;
    float u_step;
};

struct main0_out
{
    float4 gl_FragColor [[color(0)]];
};

struct main0_in
{
    float2 v_uv [[user(v_uv)]];
};

fragment main0_out main0(main0_in in [[stage_in]], constant buffer_t& buffer, texture2d<float> u_tex [[texture(0)]], sampler u_texSmplr [[sampler(0)]])
{
    main0_out out = {};
    float2 _15 = float2(1.0) / buffer.u_screen_size;
    float2 _28 = fma(in.v_uv, buffer.u_screen_size, -buffer.u_center);
    float _32 = length(_28);
    float _41 = precise::atan2(_28.y, _28.x);
    float _47 = buffer.u_radian * 0.5;
    float _53 = ceil((_47 * _32) / buffer.u_step);
    float _60 = _47 / (_53 + 0.100000001490116119384765625);
    int _157;
    float _158;
    float4 _159;
    float _160;
    _160 = 1.0;
    _159 = u_tex.sample(u_texSmplr, in.v_uv);
    _158 = _60;
    _157 = 0;
    float4 _139;
    float _142;
    float _145;
    for (; _157 < 1000; _160 = _145, _159 = _139, _158 = _142, _157++)
    {
        if (_157 >= int(_53))
        {
            break;
        }
        float _97 = _41 + _158;
        float _109 = _41 - _158;
        _139 = (_159 + u_tex.sample(u_texSmplr, ((buffer.u_center + (float2(cos(_97), sin(_97)) * _32)) * _15))) + u_tex.sample(u_texSmplr, ((buffer.u_center + (float2(cos(_109), sin(_109)) * _32)) * _15));
        _142 = _158 + _60;
        _145 = _160 + 2.0;
    }
    out.gl_FragColor = _159 / float4(_160);
    return out;
}

