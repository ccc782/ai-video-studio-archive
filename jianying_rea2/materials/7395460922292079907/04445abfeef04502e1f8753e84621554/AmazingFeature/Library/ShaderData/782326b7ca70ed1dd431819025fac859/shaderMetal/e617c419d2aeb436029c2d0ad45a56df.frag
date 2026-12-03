#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

struct buffer_t
{
    float alphaFactor;
};

struct main0_out
{
    float4 gl_FragColor [[color(0)]];
};

struct main0_in
{
    float2 fTexCoord [[user(fTexCoord)]];
    float4 screenPos [[user(screenPos)]];
};

fragment main0_out main0(main0_in in [[stage_in]], constant buffer_t& buffer, texture2d<float> mask [[texture(0)]], texture2d<float> _MainTex [[texture(1)]], sampler maskSmplr [[sampler(0)]], sampler _MainTexSmplr [[sampler(1)]])
{
    main0_out out = {};
    float4 _89 = _MainTex.sample(_MainTexSmplr, in.fTexCoord);
    float _101 = _89.w;
    float2 _126 = ((in.screenPos.xy / float2(in.screenPos.w)) * 0.5) + float2(0.5);
    float2 _149 = _126;
    _149.y = 1.0 - _126.y;
    float4 _152 = float4(fast::clamp(_89.xyz / float3(_101), float3(0.0), float3(1.0)), _101);
    _152.w = (_101 * buffer.alphaFactor) * (1.0 - mask.sample(maskSmplr, _149).x);
    out.gl_FragColor = _152;
    return out;
}

