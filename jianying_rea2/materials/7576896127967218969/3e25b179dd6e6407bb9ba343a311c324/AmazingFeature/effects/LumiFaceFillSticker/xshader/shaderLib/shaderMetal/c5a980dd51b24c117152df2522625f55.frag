#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

struct main0_out
{
    float4 o_fragColor [[color(0)]];
};

struct main0_in
{
    float2 v_imageTexCoord [[user(locn1)]];
};

fragment main0_out main0(main0_in in [[stage_in]], texture2d<float> u_imageTexture [[texture(0)]], sampler u_imageTextureSmplr [[sampler(0)]])
{
    main0_out out = {};
    out.o_fragColor = u_imageTexture.sample(u_imageTextureSmplr, in.v_imageTexCoord);
    return out;
}

