#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

struct main0_out
{
    float4 gl_FragColor [[color(0)]];
};

struct main0_in
{
    float2 uv0 [[user(uv0)]];
};

fragment main0_out main0(main0_in in [[stage_in]], texture2d<float> _MainTex [[texture(0)]], texture2d<float> inputImageTexture [[texture(1)]], sampler _MainTexSmplr [[sampler(0)]], sampler inputImageTextureSmplr [[sampler(1)]])
{
    main0_out out = {};
    float4 _88 = _MainTex.sample(_MainTexSmplr, float2(in.uv0.x, 1.0 - in.uv0.y));
    float _123 = _88.w;
    float3 _124 = float3(_123);
    out.gl_FragColor = float4(mix(inputImageTexture.sample(inputImageTextureSmplr, in.uv0).xyz, float4(fast::clamp(_88.xyz / _124, float3(0.0), float3(1.0)), _123).xyz, _124), 1.0);
    return out;
}

