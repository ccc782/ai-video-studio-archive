#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

struct main0_out
{
    float4 gl_FragColor [[color(0)]];
};

struct main0_in
{
    float2 v_uv [[user(v_uv)]];
};

fragment main0_out main0(main0_in in [[stage_in]], texture2d<float> u_base [[texture(0)]], texture2d<float> u_mask [[texture(1)]], sampler u_baseSmplr [[sampler(0)]], sampler u_maskSmplr [[sampler(1)]])
{
    main0_out out = {};
    out.gl_FragColor = u_base.sample(u_baseSmplr, in.v_uv) * u_mask.sample(u_maskSmplr, float2(in.v_uv.x, 1.0 - in.v_uv.y)).x;
    return out;
}

