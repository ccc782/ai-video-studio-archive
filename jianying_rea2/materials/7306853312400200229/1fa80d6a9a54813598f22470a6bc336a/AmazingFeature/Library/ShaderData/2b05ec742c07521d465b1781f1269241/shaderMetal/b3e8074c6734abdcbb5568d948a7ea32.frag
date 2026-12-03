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
    float _106 = fma(abs(buffer.u_Amount * 7.900000095367431640625) * length(_83), ((fast::clamp(buffer.u_Quality * 0.00999999977648258209228515625, 0.100000001490116119384765625, 1.0) * 2.599999904632568359375) * buffer.u_ScreenParams.x) * 0.001388888922519981861114501953125, 1.0);
    float _115 = (buffer.u_Amount * 1.77750003337860107421875) / floor(_106 + 1.0);
    float4 _190;
    float _191;
    _191 = 1.0;
    _190 = u_InputTex.sample(u_InputTexSmplr, in.uv0) * 1.0;
    for (float _189 = 1.0; _189 < _106; )
    {
        float _168 = (_189 * _115) * 0.01745329238474369049072265625;
        float _170 = sin(_168);
        float _172 = cos(_168);
        _191 += 1.0;
        _190 += (u_InputTex.sample(u_InputTexSmplr, ((float2x2(float2(_172, _170), float2(-_170, _172)) * _83) + buffer.u_Center)) * 1.0);
        _189 += 1.0;
        continue;
    }
    out.gl_FragColor = _190 / float4(_191);
    return out;
}

