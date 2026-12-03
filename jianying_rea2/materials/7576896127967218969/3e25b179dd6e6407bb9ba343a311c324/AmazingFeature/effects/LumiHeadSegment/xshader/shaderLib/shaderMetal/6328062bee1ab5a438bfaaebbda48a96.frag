#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

struct buffer_t
{
    int u_outputType;
};

struct main0_out
{
    float4 o_fragColor [[color(0)]];
};

struct main0_in
{
    float2 v_uv [[user(locn0)]];
};

fragment main0_out main0(main0_in in [[stage_in]], constant buffer_t& buffer, texture2d<float> u_headTex [[texture(0)]], texture2d<float> u_inputTex [[texture(1)]], sampler u_headTexSmplr [[sampler(0)]], sampler u_inputTexSmplr [[sampler(1)]])
{
    main0_out out = {};
    float4 _19 = u_headTex.sample(u_headTexSmplr, in.v_uv);
    float4 _t1;
    if (buffer.u_outputType == 0)
    {
        _t1 = u_inputTex.sample(u_inputTexSmplr, in.v_uv) * _19;
    }
    else
    {
        _t1 = u_inputTex.sample(u_inputTexSmplr, in.v_uv);
    }
    out.o_fragColor = _t1;
    return out;
}

