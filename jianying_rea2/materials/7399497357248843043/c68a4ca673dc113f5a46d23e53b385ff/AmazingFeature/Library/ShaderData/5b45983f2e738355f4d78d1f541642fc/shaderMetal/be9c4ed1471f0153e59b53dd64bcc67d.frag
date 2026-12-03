#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

struct main0_out
{
    float4 FragColor [[color(0)]];
};

struct main0_in
{
    float2 uv0 [[user(uv0)]];
};

fragment main0_out main0(main0_in in [[stage_in]], texture2d<float> u_mean [[texture(0)]], texture2d<float> u_corr [[texture(1)]], sampler u_meanSmplr [[sampler(0)]], sampler u_corrSmplr [[sampler(1)]])
{
    main0_out out = {};
    float4 _19 = u_mean.sample(u_meanSmplr, in.uv0);
    float4 _24 = u_corr.sample(u_corrSmplr, in.uv0);
    float _37 = _19.x;
    float4 _75 = float4(0.0, 0.0, 0.0, _19.w);
    _75.x = fma(-_37, _37, _24.x);
    float _47 = _19.y;
    float4 _80 = _75;
    _80.y = fma(-_47, _47, _24.y);
    float _57 = _19.z;
    float4 _85 = _80;
    _85.z = fma(-_57, _57, _24.z);
    out.FragColor = fast::clamp(_85, float4(0.0), float4(1.0));
    return out;
}

