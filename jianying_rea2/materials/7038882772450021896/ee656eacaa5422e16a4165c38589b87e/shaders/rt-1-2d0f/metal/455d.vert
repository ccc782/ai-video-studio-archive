#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

struct main0_out
{
    float2 uv0 [[user(uv0)]];
    float2 m [[user(m)]];
    float2 n [[user(n)]];
    float2 uvn [[user(uvn)]];
    float2 uv1 [[user(uv1)]];
    float4 gl_Position [[position]];
};

struct main0_in
{
    float4 position [[attribute(0)]];
    float2 texcoord0 [[attribute(1)]];
};

vertex main0_out main0(main0_in in [[stage_in]])
{
    main0_out out = {};
    float4 newPos = in.position;
    out.gl_Position = float4((in.texcoord0 * 2.0) - float2(1.0), 0.0, 1.0);
    out.gl_Position.z = 0.0;
    out.uvn = (in.position.xy * 0.5) + float2(0.5);
    out.uv0 = in.texcoord0;
    float2 pos = float2(in.position.x, ((1.0 - ((in.position.y * 0.5) + 0.5)) * 2.0) - 1.0);
    out.m = pos;
    out.n = pos * ((in.texcoord0 * 2.0) - float2(1.0));
    out.uv1 = in.texcoord0;
    out.gl_Position.z = (out.gl_Position.z + out.gl_Position.w) * 0.5;       // Adjust clip-space for Metal
    return out;
}

