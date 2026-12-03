#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

struct buffer_t
{
    float4x4 uMVP;
    float uPhase;
};

struct main0_out
{
    float2 uv0 [[user(uv0)]];
    float2 uv1 [[user(uv1)]];
    float4 gl_Position [[position]];
};

struct main0_in
{
    float3 attPosition [[attribute(0)]];
    float2 attTexcoord0 [[attribute(1)]];
};

vertex main0_out main0(main0_in in [[stage_in]], constant buffer_t& buffer)
{
    main0_out out = {};
    float4 model_postiton = buffer.uMVP * float4(in.attPosition, 1.0);
    out.uv0 = in.attTexcoord0;
    out.uv1 = ((model_postiton.xy / float2(model_postiton.w)) * 0.5) + float2(0.5);
    if (buffer.uPhase > 1.5)
    {
        out.gl_Position = model_postiton;
    }
    else
    {
        if (buffer.uPhase > 0.5)
        {
            out.gl_Position = float4((out.uv0.x * 2.0) - 1.0, ((1.0 - out.uv0.y) * 2.0) - 1.0, 0.0, 1.0);
        }
        else
        {
            out.gl_Position = float4(0.0);
        }
    }
    out.gl_Position.z = (out.gl_Position.z + out.gl_Position.w) * 0.5;       // Adjust clip-space for Metal
    return out;
}

