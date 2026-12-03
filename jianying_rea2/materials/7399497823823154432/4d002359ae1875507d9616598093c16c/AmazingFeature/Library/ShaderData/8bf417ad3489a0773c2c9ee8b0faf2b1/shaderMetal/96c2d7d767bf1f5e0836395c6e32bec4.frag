#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

struct main0_out
{
    float4 gl_FragColor [[color(0)]];
};

struct main0_in
{
    float2 fTexCoord [[user(fTexCoord)]];
    float alphaBackground [[user(alphaBackground)]];
};

fragment main0_out main0(main0_in in [[stage_in]], texture2d<float> _MainTex [[texture(0)]], sampler _MainTexSmplr [[sampler(0)]])
{
    main0_out out = {};
    float4 _48 = _MainTex.sample(_MainTexSmplr, in.fTexCoord);
    float _71 = _48.w;
    out.gl_FragColor = float4(fast::clamp(_48.xyz / float3(_71), float3(0.0), float3(1.0)), _71 * in.alphaBackground);
    return out;
}

