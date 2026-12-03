#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

struct buffer_t
{
    float2 u_Center;
    float4 u_ScreenParams;
    float u_Radius;
    float u_Convergence;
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
    float _139 = buffer.u_ScreenParams.x / buffer.u_ScreenParams.y;
    float _142 = buffer.u_Radius * pow(1.60000002384185791015625, _139 - 1.0);
    float2 _202 = in.uv0 - buffer.u_Center;
    float _210 = _202.x * _139;
    float2 _280 = _202;
    _280.x = _210;
    float _219 = length(_280);
    float _235 = _219 * fma((buffer.u_Convergence * (-203.087493896484375)) / pow(_142, 2.0), _219 * _219, 1.0);
    float _240 = precise::atan2(_210, _202.y);
    float _244 = sin(_240) * _235;
    float2 _285 = float2(_244, cos(_240) * _235);
    _285.x = _244 * (buffer.u_ScreenParams.y / buffer.u_ScreenParams.x);
    float2 _154 = float3(_285 + buffer.u_Center, _219).xy;
    float2 _277 = step(float2(0.0), _154) * step(_154, float2(1.0));
    out.gl_FragColor = ((u_InputTex.sample(u_InputTexSmplr, _154) * _277.x) * _277.y) * smoothstep(fma(_142, 0.007000000216066837310791015625, 0.001000000047497451305389404296875), fma(_142, 0.007000000216066837310791015625, -0.001000000047497451305389404296875), _219);
    return out;
}

