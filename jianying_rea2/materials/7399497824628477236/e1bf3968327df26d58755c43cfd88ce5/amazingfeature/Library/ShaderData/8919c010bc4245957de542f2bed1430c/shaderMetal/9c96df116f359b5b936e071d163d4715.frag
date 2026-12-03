#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

struct main0_out
{
    float4 gl_FragColor [[color(0)]];
};

struct main0_in
{
    float2 uv0 [[user(uv0)]];
};

fragment main0_out main0(main0_in in [[stage_in]], texture2d<float> u_OutputTex [[texture(0)]], texture2d<float> u_InputTex [[texture(1)]], sampler u_OutputTexSmplr [[sampler(0)]], sampler u_InputTexSmplr [[sampler(1)]])
{
    main0_out out = {};
    out.gl_FragColor = float4(u_OutputTex.sample(u_OutputTexSmplr, in.uv0).xyz, u_InputTex.sample(u_InputTexSmplr, in.uv0).w);
    return out;
}

