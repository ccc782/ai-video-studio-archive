#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

struct main0_out
{
    float2 v_position [[user(v_position)]];
    float2 uv0 [[user(uv0)]];
    float4 v_bloomPara [[user(v_bloomPara)]];
    float4 gl_Position [[position]];
};

struct main0_in
{
    float2 position [[attribute(0)]];
    float2 texcoord0 [[attribute(1)]];
    float4 a_bloomPara [[attribute(2)]];
};

vertex main0_out main0(main0_in in [[stage_in]])
{
    main0_out out = {};
    out.gl_Position = sign(float4((in.texcoord0 * 2.0) - float2(1.0), 0.0, 1.0));
    out.v_position = in.position;
    out.uv0 = in.texcoord0;
    out.v_bloomPara = in.a_bloomPara;
    out.gl_Position.z = (out.gl_Position.z + out.gl_Position.w) * 0.5;       // Adjust clip-space for Metal
    return out;
}

