#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

struct buffer_t
{
    float2 u_screen_size;
    float2 u_position;
    float2 u_anchor;
};

struct main0_out
{
    float2 v_uv [[user(v_uv)]];
    float4 gl_Position [[position]];
};

struct main0_in
{
    float2 attPosition [[attribute(0)]];
    float2 attUV [[attribute(1)]];
};

vertex main0_out main0(main0_in in [[stage_in]], constant buffer_t& buffer)
{
    main0_out out = {};
    out.v_uv = (fma(in.attUV, buffer.u_screen_size, -(buffer.u_position * buffer.u_screen_size)) / buffer.u_screen_size) + buffer.u_anchor;
    out.gl_Position = float4(in.attPosition, 0.0, 1.0);
    out.gl_Position.z = (out.gl_Position.z + out.gl_Position.w) * 0.5;       // Adjust clip-space for Metal
    out.gl_Position.y = -out.gl_Position.y;
    return out;
}

