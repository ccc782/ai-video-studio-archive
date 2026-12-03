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
    float _32 = (buffer.u_Amount * buffer.u_ScreenParams.x) * 0.002222222276031970977783203125;
    float2 _44 = in.uv0 - buffer.u_Center;
    float _80 = fma(abs(_32) * (fast::clamp(buffer.u_Quality * 0.00999999977648258209228515625, 0.100000001490116119384765625, 1.0) * 1.60000002384185791015625), length(_44), 1.0);
    float2 _86 = (((_44 / float2(buffer.u_ScreenParams.x)) * _32) * 1.2000000476837158203125) / float2(floor(_80));
    float4 _158;
    float _160;
    _160 = 1.0;
    _158 = u_InputTex.sample(u_InputTexSmplr, in.uv0) * 1.0;
    for (float _155 = -1.0; _155 > (-_80); )
    {
        _160 += 1.0;
        _158 += (u_InputTex.sample(u_InputTexSmplr, (in.uv0 - (_86 * _155))) * 1.0);
        _155 -= 1.0;
        continue;
    }
    float4 _157;
    float _159;
    _159 = _160;
    _157 = _158;
    for (float _156 = 1.0; _156 < _80; )
    {
        _159 += 1.0;
        _157 += (u_InputTex.sample(u_InputTexSmplr, (in.uv0 - (_86 * _156))) * 1.0);
        _156 += 1.0;
        continue;
    }
    out.gl_FragColor = _157 / float4(_159);
    return out;
}

