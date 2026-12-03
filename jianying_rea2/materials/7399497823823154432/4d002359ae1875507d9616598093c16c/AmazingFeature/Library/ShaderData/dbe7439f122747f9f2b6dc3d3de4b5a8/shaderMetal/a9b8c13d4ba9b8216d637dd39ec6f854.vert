#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

struct buffer_t
{
    float u_size;
    float4x4 u_MVP;
    float u_shift;
};

struct main0_out
{
    float2 fTexCoord [[user(fTexCoord)]];
    float4 gl_Position [[position]];
};

struct main0_in
{
    float2 position [[attribute(0)]];
    float2 texcoord0 [[attribute(1)]];
};

vertex main0_out main0(main0_in in [[stage_in]], constant buffer_t& buffer)
{
    main0_out out = {};
    out.fTexCoord.x = in.texcoord0.x;
    out.fTexCoord.y = 1.0 - in.texcoord0.y;
    float2 _32 = in.position * buffer.u_size;
    out.gl_Position = buffer.u_MVP * float4(_32.x, _32.y + buffer.u_shift, 0.0, 1.0);
    out.gl_Position.z = (out.gl_Position.z + out.gl_Position.w) * 0.5;       // Adjust clip-space for Metal
    return out;
}

