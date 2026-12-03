#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

struct main0_out
{
    float4 gl_FragColor [[color(0)]];
};

struct main0_in
{
    float2 sucaiTexCoord [[user(sucaiTexCoord)]];
};

fragment main0_out main0(main0_in in [[stage_in]], texture2d<float> sucaiImageTexture [[texture(0)]], sampler sucaiImageTextureSmplr [[sampler(0)]])
{
    main0_out out = {};
    out.gl_FragColor = sucaiImageTexture.sample(sucaiImageTextureSmplr, in.sucaiTexCoord);
    return out;
}

