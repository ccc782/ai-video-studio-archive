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
    float _39 = fast::clamp(buffer.u_Quality * 0.00999999977648258209228515625, 0.100000001490116119384765625, 1.0) * 12.0;
    float _52 = (buffer.u_Amount * buffer.u_ScreenParams.x) * 0.001388888922519981861114501953125;
    float2 _64 = in.uv0 - buffer.u_Center;
    float _70 = length(_64);
    float2 _83 = (((fast::normalize(_64) / float2(buffer.u_ScreenParams.x)) * 8.0) * sign(_52)) / float2(_39);
    float _86 = abs(_52);
    float _93 = fma(_86 * 0.20000000298023223876953125, _39, 1.0) * _70;
    float _179 = _93 * _93;
    float _184 = 0.3989399969577789306640625 / _93;
    float4 _200;
    float _201;
    _201 = _184;
    _200 = u_InputTex.sample(u_InputTexSmplr, in.uv0) * _184;
    float4 _154;
    float _157;
    for (float _199 = 1.0; _199 < 100.0; _201 = _157, _200 = _154, _199 += 1.0)
    {
        if (_199 >= (fma(_39 * _86, 0.5, 1.0) * _70))
        {
            break;
        }
        float _198 = (0.3989399969577789306640625 * exp((((-0.5) * _199) * _199) / _179)) / _93;
        _154 = _200 + (u_InputTex.sample(u_InputTexSmplr, (in.uv0 - (_83 * _199))) * _198);
        _157 = _201 + _198;
    }
    out.gl_FragColor = _200 / float4(_201);
    return out;
}

