#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

struct buffer_t
{
    float u_opacity0;
};

struct main0_out
{
    float4 gl_FragColor [[color(0)]];
};

struct main0_in
{
    float2 v_uv [[user(v_uv)]];
};

fragment main0_out main0(main0_in in [[stage_in]], constant buffer_t& buffer, texture2d<float> u_tex1 [[texture(0)]], texture2d<float> u_tex0 [[texture(1)]], sampler u_tex1Smplr [[sampler(0)]], sampler u_tex0Smplr [[sampler(1)]])
{
    main0_out out = {};
    float4 _28 = u_tex0.sample(u_tex0Smplr, in.v_uv) * buffer.u_opacity0;
    out.gl_FragColor = _28 + (u_tex1.sample(u_tex1Smplr, in.v_uv) * (1.0 - _28.w));
    return out;
}

