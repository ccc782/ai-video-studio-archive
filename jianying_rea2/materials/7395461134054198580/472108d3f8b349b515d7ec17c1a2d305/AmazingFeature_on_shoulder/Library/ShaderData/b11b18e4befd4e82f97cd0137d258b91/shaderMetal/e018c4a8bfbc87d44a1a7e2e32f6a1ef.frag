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
    float4 screenPos [[user(screenPos)]];
};

fragment main0_out main0(main0_in in [[stage_in]], texture2d<float> _MainTex [[texture(0)]], texture2d<float> inputTex [[texture(1)]], sampler _MainTexSmplr [[sampler(0)]], sampler inputTexSmplr [[sampler(1)]])
{
    main0_out out = {};
    float4 _53 = inputTex.sample(inputTexSmplr, (((in.screenPos.xy / float2(in.screenPos.w)) * 0.5) + float2(0.5)));
    out.gl_FragColor = float4(_53.xyz * _MainTex.sample(_MainTexSmplr, in.fTexCoord).xyz, _53.w);
    return out;
}

