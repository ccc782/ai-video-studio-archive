#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

struct buffer_t
{
    float u_exp0;
    float u_exp1;
    float u_mix;
};

struct main0_out
{
    float4 gl_FragColor [[color(0)]];
};

struct main0_in
{
    float2 uv0 [[user(uv0)]];
};

fragment main0_out main0(main0_in in [[stage_in]], constant buffer_t& buffer, texture2d<float> u_blurA4 [[texture(0)]], texture2d<float> u_blurB4 [[texture(1)]], sampler u_blurA4Smplr [[sampler(0)]], sampler u_blurB4Smplr [[sampler(1)]])
{
    main0_out out = {};
    float4 _44 = u_blurA4.sample(u_blurA4Smplr, in.uv0);
    float4 _49 = u_blurB4.sample(u_blurB4Smplr, in.uv0);
    float _58 = _44.w;
    float _121 = step(0.0, -_58);
    float _66 = _49.w;
    float _136 = step(0.0, -_66);
    float3 _86 = fast::clamp(((_44.xyz / float3(_58 + _121)) * (1.0 - _121)) * buffer.u_exp0, float3(0.0), float3(1.0)) * _58;
    float4 _150 = _44;
    _150.x = _86.x;
    float4 _152 = _150;
    _152.y = _86.y;
    float4 _154 = _152;
    _154.z = _86.z;
    float3 _99 = fast::clamp(((_49.xyz / float3(_66 + _136)) * (1.0 - _136)) * buffer.u_exp1, float3(0.0), float3(1.0)) * _66;
    float4 _157 = _49;
    _157.x = _99.x;
    float4 _159 = _157;
    _159.y = _99.y;
    float4 _161 = _159;
    _161.z = _99.z;
    out.gl_FragColor = mix(_154, _161, float4(buffer.u_mix));
    return out;
}

