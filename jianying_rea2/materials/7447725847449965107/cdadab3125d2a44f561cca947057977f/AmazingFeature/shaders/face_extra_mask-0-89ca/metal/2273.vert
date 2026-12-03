#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

struct buffer_t
{
    float4 u_ScreenSize;
    float4x4 u_MVP0;
    float4x4 u_MVP1;
    float4x4 u_MVP2;
    float4x4 u_MVP3;
    float4x4 u_MVP4;
};

struct main0_out
{
    float2 uv [[user(uv)]];
    float2 uv0 [[user(uv0)]];
    float2 uv1 [[user(uv1)]];
    float2 uv2 [[user(uv2)]];
    float2 uv3 [[user(uv3)]];
    float2 uv4 [[user(uv4)]];
    float4 gl_Position [[position]];
};

struct main0_in
{
    float3 attPosition [[attribute(0)]];
    float2 attUV [[attribute(1)]];
};

vertex main0_out main0(main0_in in [[stage_in]], constant buffer_t& buffer)
{
    main0_out out = {};
    out.gl_Position = float4(in.attPosition.xy, 0.0, 1.0);
    float2 screen_position = (in.attPosition.xy + float2(1.0)) / float2(2.0);
    screen_position = float2(screen_position.x, 1.0 - screen_position.y);
    screen_position *= buffer.u_ScreenSize.xy;
    out.uv = in.attUV;
    out.uv0 = (buffer.u_MVP0 * float4(screen_position, 0.0, 1.0)).xy;
    out.uv1 = (buffer.u_MVP1 * float4(screen_position, 0.0, 1.0)).xy;
    out.uv2 = (buffer.u_MVP2 * float4(screen_position, 0.0, 1.0)).xy;
    out.uv3 = (buffer.u_MVP3 * float4(screen_position, 0.0, 1.0)).xy;
    out.uv4 = (buffer.u_MVP4 * float4(screen_position, 0.0, 1.0)).xy;
    out.gl_Position.z = (out.gl_Position.z + out.gl_Position.w) * 0.5;       // Adjust clip-space for Metal
    return out;
}

