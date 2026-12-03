#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

struct buffer_t
{
    float u_opacity2;
    float u_opacity3;
};

struct main0_out
{
    float4 gl_FragColor [[color(0)]];
};

struct main0_in
{
    float2 v_uv [[user(v_uv)]];
};

fragment main0_out main0(main0_in in [[stage_in]], constant buffer_t& buffer, texture2d<float> u_base [[texture(0)]], texture2d<float> u_src2 [[texture(1)]], texture2d<float> u_src3 [[texture(2)]], sampler u_baseSmplr [[sampler(0)]], sampler u_src2Smplr [[sampler(1)]], sampler u_src3Smplr [[sampler(2)]])
{
    main0_out out = {};
    float4 _1043 = u_src2.sample(u_src2Smplr, in.v_uv) * buffer.u_opacity2;
    float4 _1146 = _1043 + (u_base.sample(u_baseSmplr, in.v_uv) * (1.0 - _1043.w));
    float4 _1057 = u_src3.sample(u_src3Smplr, in.v_uv) * buffer.u_opacity3;
    float _2458 = _1146.w;
    float3 _2695 = _1146.xyz / float3(_2458 + 9.9999997473787516355514526367188e-05);
    float _2463 = _1057.w;
    out.gl_FragColor = float4(mix(_2695, fma(_2695 - float3(1.0), float3(1.0) - (_1057.xyz / float3(_2463 + 9.9999997473787516355514526367188e-05)), float3(1.0)), float3(_2463)), 1.0) * _2458;
    return out;
}

