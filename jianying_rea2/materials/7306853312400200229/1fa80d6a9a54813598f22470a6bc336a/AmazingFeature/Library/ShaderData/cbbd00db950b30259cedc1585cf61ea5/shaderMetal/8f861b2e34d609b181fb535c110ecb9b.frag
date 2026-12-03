#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

struct buffer_t
{
    float u_Quality;
    float u_Amount;
    float4 u_ScreenParams;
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
    float _33 = (buffer.u_Amount * buffer.u_ScreenParams.x) * 0.00444444455206394195556640625;
    float2 _45 = in.uv0 - buffer.u_Center;
    float _80 = fma(abs(_33) * (fast::clamp(buffer.u_Quality * 0.00999999977648258209228515625, 0.100000001490116119384765625, 1.0) * 1.7999999523162841796875), length(_45), 1.0);
    float2 _86 = (((_45 / float2(buffer.u_ScreenParams.x)) * _33) * 1.0) / float2(floor(_80));
    float4 _129;
    float _130;
    _130 = 1.0;
    _129 = u_InputTex.sample(u_InputTexSmplr, in.uv0) * 1.0;
    for (float _128 = 1.0; _128 < _80; )
    {
        _130 += 1.0;
        _129 += (u_InputTex.sample(u_InputTexSmplr, (in.uv0 - (_86 * _128))) * 1.0);
        _128 += 1.0;
        continue;
    }
    out.gl_FragColor = _129 / float4(_130);
    return out;
}

