#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

struct buffer_t
{
    float intensity;
};

constant float4 _123 = {};

struct main0_out
{
    float4 gl_FragColor [[color(0)]];
};

struct main0_in
{
    float2 uv0 [[user(uv0)]];
    float2 uv1 [[user(uv1)]];
};

fragment main0_out main0(main0_in in [[stage_in]], constant buffer_t& buffer, texture2d<float> u_basic [[texture(0)]], texture2d<float> u_mask1 [[texture(1)]], sampler u_basicSmplr [[sampler(0)]], sampler u_mask1Smplr [[sampler(1)]])
{
    main0_out out = {};
    float4 _31 = u_basic.sample(u_basicSmplr, in.uv1);
    float4 _41 = u_mask1.sample(u_mask1Smplr, in.uv0) * buffer.intensity;
    float _46 = _31.w;
    float3 _52 = _31.xyz / float3(_46 + 9.9999997473787516355514526367188e-05);
    float4 _108 = _123;
    _108.x = _52.x;
    float4 _110 = _108;
    _110.y = _52.y;
    float4 _112 = _110;
    _112.z = _52.z;
    float _63 = _41.w;
    float3 _68 = _41.xyz / float3(_63 + 9.9999997473787516355514526367188e-05);
    float4 _115 = _123;
    _115.x = _68.x;
    float4 _117 = _115;
    _117.y = _68.y;
    float4 _119 = _117;
    _119.z = _68.z;
    out.gl_FragColor = float4(mix(_112.xyz, _112.xyz * _119.xyz, float3(_63)), 1.0) * _46;
    return out;
}

