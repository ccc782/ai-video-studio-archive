#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

struct main0_out
{
    float4 gl_FragColor [[color(0)]];
};

struct main0_in
{
    float2 texCoord [[user(texCoord)]];
};

fragment main0_out main0(main0_in in [[stage_in]], texture2d<float> facialMaskTexture [[texture(0)]], sampler facialMaskTextureSmplr [[sampler(0)]])
{
    main0_out out = {};
    float4 mask = facialMaskTexture.sample(facialMaskTextureSmplr, in.texCoord);
    out.gl_FragColor = float4(mask.xyz, 1.0);
    return out;
}

