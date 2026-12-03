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

fragment main0_out main0(main0_in in [[stage_in]], texture2d<float> u_inputTex [[texture(0)]], texture2d<float> u_facialMaskTex [[texture(1)]], sampler u_inputTexSmplr [[sampler(0)]], sampler u_facialMaskTexSmplr [[sampler(1)]])
{
    main0_out out = {};
    float4 oriColor = u_inputTex.sample(u_inputTexSmplr, in.uv0);
    float4 facialMask = u_facialMaskTex.sample(u_facialMaskTexSmplr, in.uv0);
    out.gl_FragColor = float4(oriColor.xyz, facialMask.x);
    return out;
}

