#pragma clang diagnostic ignored "-Wmissing-prototypes"

#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

struct buffer_t
{
    float2 u_scale;
    float2 u_offset;
    int u_comp;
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
float2 _f0(thread const float2& _p0, thread const float2& _p1, thread const float2& _p2)
{
    return ((_p0 - _p2) / _p1) + _p2;
}

static inline __attribute__((always_inline))
float _f1(thread const float& _p0, thread const float& _p1)
{
    return _p0 + (_p1 * (1.0 - _p0));
}

static inline __attribute__((always_inline))
float4 _f2(thread const float4& _p0, thread const float4& _p1)
{
    float param = _p0.w;
    float param_1 = _p1.w;
    return float4((_p0.xyz * (1.0 - _p1.w)) + _p1.xyz, _f1(param, param_1));
}

fragment main0_out main0(main0_in in [[stage_in]], constant buffer_t& buffer, texture2d<float> u_inputTex [[texture(0)]], texture2d<float> u_headTex [[texture(1)]], sampler u_inputTexSmplr [[sampler(0)]], sampler u_headTexSmplr [[sampler(1)]])
{
    main0_out out = {};
    float2 param = in.v_uv;
    float2 param_1 = buffer.u_scale;
    float2 param_2 = buffer.u_offset;
    float4 _96 = u_inputTex.sample(u_inputTexSmplr, in.v_uv);
    float4 _101 = u_headTex.sample(u_headTexSmplr, _f0(param, param_1, param_2));
    float4 _t5;
    if (buffer.u_comp == 1)
    {
        float4 param_3 = _96;
        float4 param_4 = _101;
        _t5 = _f2(param_3, param_4);
    }
    else
    {
        _t5 = _101;
    }
    if (buffer.u_comp == 2)
    {
        _t5 = _96;
    }
    out.o_fragColor = _t5;
    return out;
}

