#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

struct buffer_t
{
    int baseTexWidth;
    int baseTexHeight;
};

struct main0_out
{
    float2 uv [[user(uv)]];
    float2 uRenderSize [[user(uRenderSize)]];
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
    out.uRenderSize = float2(float(buffer.baseTexWidth), float(buffer.baseTexHeight));
    out.gl_Position.z = (out.gl_Position.z + out.gl_Position.w) * 0.5;       // Adjust clip-space for Metal
    return out;
}

