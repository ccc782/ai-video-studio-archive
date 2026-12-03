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
    float2 _106 = in.uv0 - buffer.u_Center;
    float _133 = fma(abs(buffer.u_Amount * 7.900000095367431640625) * length(_106), ((fast::clamp(buffer.u_Quality * 0.00999999977648258209228515625, 0.100000001490116119384765625, 1.0) * 2.599999904632568359375) * buffer.u_ScreenParams.x) * 0.001388888922519981861114501953125, 1.0);
    float _143 = (buffer.u_Amount * 1.77750003337860107421875) / floor(_133 + 1.0);
    float4 _253;
    float _254;
    _254 = 0.066490001976490020751953125;
    _253 = u_InputTex.sample(u_InputTexSmplr, in.uv0) * 0.066490001976490020751953125;
    for (float _252 = 1.0; _252 < _133; )
    {
        float _156 = _252 / _133;
        float _220 = exp(((_156 * (-6.0)) * (_156 * 12.0)) * 0.02777777798473834991455078125);
        float _231 = (_252 * _143) * 0.01745329238474369049072265625;
        float _233 = sin(_231);
        float _235 = cos(_231);
        _254 = fma(_220, 0.066490001976490020751953125, _254);
        _253 += (u_InputTex.sample(u_InputTexSmplr, ((float2x2(float2(_235, _233), float2(-_233, _235)) * _106) + buffer.u_Center)) * (_220 * 0.066490001976490020751953125));
        _252 += 1.0;
        continue;
    }
    out.gl_FragColor = _253 / float4(_254);
    return out;
}

