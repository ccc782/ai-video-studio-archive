#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

struct buffer_t
{
    float2 myScale;
};

struct main0_out
{
    float4 gl_FragColor [[color(0)]];
};

struct main0_in
{
    float2 uv0 [[user(uv0)]];
};

fragment main0_out main0(main0_in in [[stage_in]], constant buffer_t& buffer, texture2d<float> u_InputTexture [[texture(0)]], texture2d<float> _MainTex [[texture(1)]], sampler u_InputTextureSmplr [[sampler(0)]], sampler _MainTexSmplr [[sampler(1)]])
{
    main0_out out = {};
    float4 _1677 = u_InputTexture.sample(u_InputTextureSmplr, in.uv0);
    float2 _1683 = in.uv0 - float2(0.5);
    out.gl_FragColor = float4(fast::min(_1677.xyz + _MainTex.sample(_MainTexSmplr, (float2(_1683.x * buffer.myScale.x, _1683.y * buffer.myScale.y) + float2(0.5))).xyz, float3(1.0)) * 1.0, _1677.w);
    return out;
}

