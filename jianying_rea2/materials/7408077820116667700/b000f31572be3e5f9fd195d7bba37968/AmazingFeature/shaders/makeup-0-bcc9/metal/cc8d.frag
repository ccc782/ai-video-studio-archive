#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

struct buffer_t
{
    float opacity;
};

struct main0_out
{
    float4 gl_FragColor [[color(0)]];
};

struct main0_in
{
    float2 texCoord [[user(texCoord)]];
};

fragment main0_out main0(main0_in in [[stage_in]], constant buffer_t& buffer, texture2d<float> sucaiTexture [[texture(0)]], sampler sucaiTextureSmplr [[sampler(0)]])
{
    main0_out out = {};
    float4 sucai = sucaiTexture.sample(sucaiTextureSmplr, in.texCoord);
    out.gl_FragColor = float4(sucai.xyz, buffer.opacity);
    return out;
}

