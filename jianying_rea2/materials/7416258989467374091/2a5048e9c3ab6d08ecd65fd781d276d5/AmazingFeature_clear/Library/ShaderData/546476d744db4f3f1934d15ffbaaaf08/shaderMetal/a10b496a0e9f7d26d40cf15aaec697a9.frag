#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

struct buffer_t
{
    float sat_ratio;
};

struct main0_out
{
    float4 gl_FragColor [[color(0)]];
};

struct main0_in
{
    float2 uv0 [[user(uv0)]];
};

fragment main0_out main0(main0_in in [[stage_in]], constant buffer_t& buffer, texture2d<float> u_albedo [[texture(0)]], sampler u_albedoSmplr [[sampler(0)]])
{
    main0_out out = {};
    float4 _162 = u_albedo.sample(u_albedoSmplr, in.uv0);
    float _206 = _162.z;
    float _207 = _162.y;
    float4 _226 = mix(float4(_206, _207, -1.0, 0.666666686534881591796875), float4(_207, _206, 0.0, -0.3333333432674407958984375), float4(step(_206, _207)));
    float _230 = _162.x;
    float _231 = _226.x;
    float4 _249 = mix(float4(_231, _226.yw, _230), float4(_230, _226.yz, _231), float4(step(_231, _230)));
    float _251 = _249.x;
    float _253 = _249.w;
    float _255 = _249.y;
    float _257 = _251 - fast::min(_253, _255);
    float4 _327 = _162;
    _327.x = abs(_249.z + ((_253 - _255) / fma(6.0, _257, 1.0000000133514319600180897396058e-10)));
    float3 _311 = mix(float3(1.0), fast::clamp(abs((fract(_327.xxx + float3(1.0, 0.666666686534881591796875, 0.3333333432674407958984375)) * 6.0) - float3(3.0)) - float3(1.0), float3(0.0), float3(1.0)), float3((_257 / (_251 + 1.0000000133514319600180897396058e-10)) * buffer.sat_ratio)) * _251;
    float4 _338 = _327;
    _338.x = _311.x;
    float4 _340 = _338;
    _340.y = _311.y;
    float4 _342 = _340;
    _342.z = _311.z;
    out.gl_FragColor = _342;
    return out;
}

