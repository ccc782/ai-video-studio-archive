#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

struct main0_out
{
    float2 v_texcoord [[user(v_texcoord)]];
    float4 v_opacity [[user(v_opacity)]];
    float4 gl_Position [[position]];
};

struct main0_in
{
    float3 a_position [[attribute(0)]];
    float2 a_texcoord [[attribute(1)]];
    float4 a_opacity [[attribute(2)]];
};

vertex main0_out main0(main0_in in [[stage_in]])
{
    main0_out out = {};
    out.gl_Position = float4(in.a_position, 1.0);
    out.v_texcoord = in.a_texcoord;
    out.v_opacity = in.a_opacity;
    out.gl_Position.z = (out.gl_Position.z + out.gl_Position.w) * 0.5;       // Adjust clip-space for Metal
    return out;
}

