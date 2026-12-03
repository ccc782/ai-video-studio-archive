#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

struct buffer_t
{
    float2 u_texelStep;
    float u_radius;
};

struct main0_out
{
    float2 uv [[user(uv)]];
    float4 textureShift_1 [[user(textureShift_1)]];
    float4 textureShift_2 [[user(textureShift_2)]];
    float4 textureShift_3 [[user(textureShift_3)]];
    float4 textureShift_4 [[user(textureShift_4)]];
    float4 textureShift_5 [[user(textureShift_5)]];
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
    out.gl_Position = float4(in.attPosition, 1.0);
    out.uv = in.attUV;
    float2 singleStepOffset = float2(buffer.u_texelStep.x * buffer.u_radius, buffer.u_texelStep.y * buffer.u_radius);
    out.textureShift_1 = float4(out.uv - singleStepOffset, out.uv + singleStepOffset);
    out.textureShift_2 = float4(out.uv - (singleStepOffset * 2.0), out.uv + (singleStepOffset * 2.0));
    out.textureShift_3 = float4(out.uv - (singleStepOffset * 3.0), out.uv + (singleStepOffset * 3.0));
    out.textureShift_4 = float4(out.uv - (singleStepOffset * 4.0), out.uv + (singleStepOffset * 4.0));
    out.textureShift_5 = float4(out.uv - (singleStepOffset * 5.0), out.uv + (singleStepOffset * 5.0));
    out.gl_Position.z = (out.gl_Position.z + out.gl_Position.w) * 0.5;       // Adjust clip-space for Metal
    return out;
}

