#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

struct main0_out
{
    float2 fTexCoord [[user(locn0)]];
    float4 screenPos [[user(locn1)]];
    float dist [[user(locn2)]];
    float4 gl_Position [[position]];
};

struct main0_in
{
    float3 a_position [[attribute(0)]];
    float2 a_texcoord0 [[attribute(1)]];
};

vertex main0_out main0(main0_in in [[stage_in]])
{
    main0_out out = {};
    out.fTexCoord.x = in.a_texcoord0.x;
    out.fTexCoord.y = 1.0 - in.a_texcoord0.y;
    out.screenPos = float4(in.a_position.xy, 0.0, 1.0);
    out.gl_Position = out.screenPos;
    out.dist = in.a_position.z;
    out.gl_Position.z = (out.gl_Position.z + out.gl_Position.w) * 0.5;       // Adjust clip-space for Metal
    return out;
}

