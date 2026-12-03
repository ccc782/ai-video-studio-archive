#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

struct buffer_t
{
    float4x4 u_MVP;
};

struct main0_out
{
    float2 v_src_uv [[user(v_src_uv)]];
    float2 v_material_uv [[user(v_material_uv)]];
    float4 gl_Position [[position]];
};

struct main0_in
{
    float4 position [[attribute(0)]];
    float4 posoffset [[attribute(1)]];
    float2 uv [[attribute(2)]];
};

vertex main0_out main0(main0_in in [[stage_in]], constant buffer_t& buffer)
{
    main0_out out = {};
    if (in.posoffset.z > 0.0)
    {
        out.gl_Position = buffer.u_MVP * (in.position + (in.posoffset * 2.0));
    }
    else
    {
        out.gl_Position = buffer.u_MVP * (in.position + in.posoffset);
    }
    out.v_src_uv = ((out.gl_Position.xy / float2(out.gl_Position.w)) * 0.5) + float2(0.5);
    out.v_material_uv = in.uv;
    out.gl_Position.z = (out.gl_Position.z + out.gl_Position.w) * 0.5;       // Adjust clip-space for Metal
    return out;
}

