#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

struct buffer_t
{
    float alpha;
};

struct main0_out
{
    float4 gl_FragColor [[color(0)]];
};

struct main0_in
{
    float2 fTexCoord [[user(fTexCoord)]];
};

fragment main0_out main0(main0_in in [[stage_in]], constant buffer_t& buffer, texture2d<float> main1Tex [[texture(0)]], texture2d<float> main2Tex [[texture(1)]], sampler main1TexSmplr [[sampler(0)]], sampler main2TexSmplr [[sampler(1)]])
{
    main0_out out = {};
    out.gl_FragColor = mix(main1Tex.sample(main1TexSmplr, in.fTexCoord), main2Tex.sample(main2TexSmplr, in.fTexCoord), float4(buffer.alpha));
    return out;
}

