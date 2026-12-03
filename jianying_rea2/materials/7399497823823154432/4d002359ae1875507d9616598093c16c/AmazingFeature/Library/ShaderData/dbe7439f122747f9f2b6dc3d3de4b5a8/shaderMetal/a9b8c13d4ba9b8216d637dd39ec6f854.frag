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
};

fragment main0_out main0(main0_in in [[stage_in]], texture2d<float> _MainTex [[texture(0)]], sampler _MainTexSmplr [[sampler(0)]])
{
    main0_out out = {};
    float4 _49 = _MainTex.sample(_MainTexSmplr, in.fTexCoord);
    float _58 = _49.w;
    out.gl_FragColor = float4(fast::clamp(_49.xyz / float3(_58), float3(0.0), float3(1.0)), _58);
    return out;
}

