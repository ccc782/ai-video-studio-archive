#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

struct buffer_t
{
    float2 u_screenSize;
    float2 u_spriteSize;
    float2 u_position1;
    float2 u_position2;
};

struct main0_out
{
    float2 v_uv1 [[user(v_uv1)]];
    float2 v_uv2 [[user(v_uv2)]];
    float4 gl_Position [[position]];
};

struct main0_in
{
    float4 a_position [[attribute(0)]];
    float2 a_texcoord0 [[attribute(1)]];
};

vertex main0_out main0(main0_in in [[stage_in]], constant buffer_t& buffer)
{
    main0_out out = {};
    out.v_uv1 = (fma(in.a_texcoord0, buffer.u_screenSize, -(buffer.u_position1 * buffer.u_screenSize)) / buffer.u_spriteSize) + float2(0.5);
    out.v_uv2 = (fma(in.a_texcoord0, buffer.u_screenSize, -(buffer.u_position2 * buffer.u_screenSize)) / buffer.u_spriteSize) + float2(0.5);
    out.gl_Position = in.a_position;
    out.gl_Position.z = (out.gl_Position.z + out.gl_Position.w) * 0.5;       // Adjust clip-space for Metal
    return out;
}

