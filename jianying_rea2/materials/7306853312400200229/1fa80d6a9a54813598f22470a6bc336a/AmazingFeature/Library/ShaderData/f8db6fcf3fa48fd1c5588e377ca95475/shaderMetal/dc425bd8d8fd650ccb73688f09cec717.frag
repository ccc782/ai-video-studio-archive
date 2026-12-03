#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

struct buffer_t
{
    float u_Quality;
    float4 u_ScreenParams;
    float u_Amount;
    float2 u_Center;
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
    float2 _83 = in.uv0 - buffer.u_Center;
    float _108 = fma((abs(buffer.u_Amount * 7.900000095367431640625) * length(_83)) * (((fast::clamp(buffer.u_Quality * 0.00999999977648258209228515625, 0.100000001490116119384765625, 1.0) * 2.599999904632568359375) * buffer.u_ScreenParams.x) * 0.001388888922519981861114501953125), 0.5, 1.0);
    float _115 = 1.0 - _108;
    float _211;
    _211 = 0.0;
    for (float _209 = _115; _209 < _108; )
    {
        _211 += 1.0;
        _209 += 1.0;
        continue;
    }
    float _133 = (buffer.u_Amount * 1.77750003337860107421875) / _211;
    float4 _214;
    float _216;
    _216 = 0.0;
    _214 = float4(0.0);
    for (float _212 = 0.0; _212 < _211; )
    {
        float _188 = fma(buffer.u_Amount, -0.888750016689300537109375, _212 * _133) * 0.01745329238474369049072265625;
        float _190 = sin(_188);
        float _192 = cos(_188);
        _216 += 1.0;
        _214 += (u_InputTex.sample(u_InputTexSmplr, ((float2x2(float2(_192, _190), float2(-_190, _192)) * _83) + buffer.u_Center)) * 1.0);
        _212 += 1.0;
        continue;
    }
    out.gl_FragColor = _214 / float4(_216);
    return out;
}

