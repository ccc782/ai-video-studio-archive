#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

struct buffer_t
{
    float2 u_screenSize;
    float u_scaleA;
    float u_scaleB;
    float2 u_spriteSize;
    float u_rotate;
};

struct main0_out
{
    float2 v_uvA [[user(v_uvA)]];
    float2 v_uvB [[user(v_uvB)]];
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
    float2 _165 = fma(in.a_texcoord0, buffer.u_screenSize, buffer.u_screenSize * float2(-0.5));
    out.v_uvA = (_165 / (buffer.u_screenSize * float2(buffer.u_scaleA))) + float2(0.5);
    out.v_uvB = (_165 / (buffer.u_screenSize * float2(buffer.u_scaleB))) + float2(0.5);
    float _238 = buffer.u_rotate * 0.01745329238474369049072265625;
    float _240 = cos(_238);
    float _242 = sin(_238);
    out.v_uv1 = (float2(dot(float2(_240, _242), _165), dot(float2(-_242, _240), _165)) / buffer.u_spriteSize) + float2(0.5);
    out.v_uv1.y = 1.0 - out.v_uv1.y;
    out.gl_Position = in.a_position;
    out.gl_Position.z = (out.gl_Position.z + out.gl_Position.w) * 0.5;       // Adjust clip-space for Metal
    return out;
}

