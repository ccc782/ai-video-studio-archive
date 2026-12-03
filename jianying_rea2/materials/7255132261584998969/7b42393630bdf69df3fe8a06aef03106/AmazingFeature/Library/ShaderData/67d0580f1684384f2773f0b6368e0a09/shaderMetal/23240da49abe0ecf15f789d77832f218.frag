#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

struct buffer_t
{
    float u_opacity1;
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

fragment main0_out main0(main0_in in [[stage_in]], constant buffer_t& buffer, texture2d<float> u_base [[texture(0)]], texture2d<float> u_src1 [[texture(1)]], texture2d<float> u_src2 [[texture(2)]], texture2d<float> u_src3 [[texture(3)]], sampler u_baseSmplr [[sampler(0)]], sampler u_src1Smplr [[sampler(1)]], sampler u_src2Smplr [[sampler(2)]], sampler u_src3Smplr [[sampler(3)]])
{
    main0_out out = {};
    float4 _1033 = u_base.sample(u_baseSmplr, in.v_uv);
    float4 _1043 = u_src1.sample(u_src1Smplr, in.v_uv) * buffer.u_opacity1;
    float _1165 = _1033.w;
    float3 _1402 = _1033.xyz / float3(_1165 + 9.9999997473787516355514526367188e-05);
    float _1170 = _1043.w;
    float4 _1057 = u_src2.sample(u_src2Smplr, in.v_uv) * buffer.u_opacity2;
    float4 _2467 = _1057 + ((float4(mix(_1402, fma(_1402 - float3(1.0), float3(1.0) - (_1043.xyz / float3(_1170 + 9.9999997473787516355514526367188e-05)), float3(1.0)), float3(_1170)), 1.0) * _1165) * (1.0 - _1057.w));
    float4 _1071 = u_src3.sample(u_src3Smplr, in.v_uv) * buffer.u_opacity3;
    float _3779 = _2467.w;
    float3 _4016 = _2467.xyz / float3(_3779 + 9.9999997473787516355514526367188e-05);
    float _3784 = _1071.w;
    out.gl_FragColor = float4(mix(_4016, fma(_4016 - float3(1.0), float3(1.0) - (_1071.xyz / float3(_3784 + 9.9999997473787516355514526367188e-05)), float3(1.0)), float3(_3784)), 1.0) * _3779;
    return out;
}

