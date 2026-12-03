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

fragment main0_out main0(main0_in in [[stage_in]], texture2d<float> inputTexture [[texture(0)]], texture2d<float> seqTexture [[texture(1)]], sampler inputTextureSmplr [[sampler(0)]], sampler seqTextureSmplr [[sampler(1)]])
{
    main0_out out = {};
    float4 _24 = seqTexture.sample(seqTextureSmplr, in.uv0);
    out.gl_FragColor = fast::clamp(float4(_24.xyz + (inputTexture.sample(inputTextureSmplr, in.uv0).xyz * (1.0 - _24.w)), 1.0), float4(0.0), float4(1.0));
    return out;
}

