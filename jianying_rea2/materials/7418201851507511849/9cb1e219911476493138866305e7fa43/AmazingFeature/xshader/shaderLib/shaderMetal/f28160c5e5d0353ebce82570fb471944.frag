#pragma clang diagnostic ignored "-Wmissing-prototypes"

#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

struct buffer_t
{
    float u_opacity0;
};

struct main0_out
{
    float4 o_fragColor [[color(0)]];
};

struct main0_in
{
    float2 v_uv [[user(locn0)]];
};

static inline __attribute__((always_inline))
float3 _f1(thread const float3& _p0, thread const float& _p1)
{
    return _p0 / float3(_p1 + 9.9999997473787516355514526367188e-05);
}

static inline __attribute__((always_inline))
float3 _f0(thread const float3& _p0, thread const float3& _p1)
{
    return fast::min(_p1 + _p0, float3(1.0));
}

static inline __attribute__((always_inline))
float4 _f2(thread const float4& _p0, thread const float4& _p1)
{
    float3 param = _p0.xyz;
    float param_1 = _p0.w;
    float3 param_2 = _f1(param, param_1);
    float3 param_3 = _p1.xyz;
    return float4(_f0(param_2, param_3), 1.0) * _p0.w;
}

fragment main0_out main0(main0_in in [[stage_in]], constant buffer_t& buffer, texture2d<float> u_base [[texture(0)]], texture2d<float> u_src0 [[texture(1)]], sampler u_baseSmplr [[sampler(0)]], sampler u_src0Smplr [[sampler(1)]])
{
    main0_out out = {};
    float4 param = u_base.sample(u_baseSmplr, in.v_uv);
    float4 param_1 = u_src0.sample(u_src0Smplr, in.v_uv) * buffer.u_opacity0;
    out.o_fragColor = _f2(param, param_1);
    return out;
}

