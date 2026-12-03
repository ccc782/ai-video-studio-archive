#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

struct buffer_t
{
    float mysize;
};

struct main0_out
{
    float2 uv0 [[user(uv0)]];
    float lastR [[user(lastR)]];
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
    out.uv0 = in.attUV;
    out.lastR = 1.0;
    for (float _55 = 0.0; _55 < 200.0; _55 += 1.0)
    {
        if (_55 > buffer.mysize)
        {
            break;
        }
        out.lastR += (1.0 / out.lastR);
    }
    out.gl_Position.z = (out.gl_Position.z + out.gl_Position.w) * 0.5;       // Adjust clip-space for Metal
    return out;
}

