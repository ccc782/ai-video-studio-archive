#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

struct buffer_t
{
    float2 u_screen_size;
    float2 u_size;
    float2 u_position;
    float2 u_anchor;
    float u_scale;
    float u_angle;
};

struct main0_out
{
    float2 v_uv [[user(v_uv)]];
    float2 v_uv1 [[user(v_uv1)]];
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
    out.v_uv = in.a_texcoord0;
    float _113 = buffer.u_angle * 0.01745329238474369049072265625;
    float _115 = cos(_113);
    float _117 = sin(_113);
    float2 _132 = fma(in.a_texcoord0, buffer.u_screen_size, -(buffer.u_position * buffer.u_screen_size));
    out.v_uv1 = (float2(dot(float2(_115, _117), _132), dot(float2(-_117, _115), _132)) / (buffer.u_size * float2(buffer.u_scale))) + buffer.u_anchor;
    out.gl_Position = in.a_position;
    out.gl_Position.z = (out.gl_Position.z + out.gl_Position.w) * 0.5;       // Adjust clip-space for Metal
    return out;
}

