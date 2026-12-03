#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

struct buffer_t
{
    float4x4 u_MVP;
    int _Atlas_Rotated;
    float4 _MainTex_ST;
};

struct main0_out
{
    float2 uv0 [[user(uv0)]];
    float4 ucolor [[user(ucolor)]];
    float4 gl_Position [[position]];
};

struct main0_in
{
    float4 position [[attribute(0)]];
    float2 texcoord0 [[attribute(1)]];
    float4 color [[attribute(2)]];
};

vertex main0_out main0(main0_in in [[stage_in]], constant buffer_t& buffer)
{
    main0_out out = {};
    out.gl_Position = buffer.u_MVP * in.position;
    float2 _105;
    if (buffer._Atlas_Rotated >= 1)
    {
        _105 = float2(in.texcoord0.y, in.texcoord0.x);
    }
    else
    {
        _105 = float2(in.texcoord0.x, 1.0 - in.texcoord0.y);
    }
    out.uv0 = fma(_105, buffer._MainTex_ST.xy, buffer._MainTex_ST.zw);
    out.ucolor = in.color;
    out.gl_Position.z = (out.gl_Position.z + out.gl_Position.w) * 0.5;       // Adjust clip-space for Metal
    return out;
}

