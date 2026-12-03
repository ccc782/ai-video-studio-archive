#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

struct buffer_t
{
    float mixImgIns;
};

struct main0_out
{
    float4 gl_FragColor [[color(0)]];
};

struct main0_in
{
    float2 uv0 [[user(uv0)]];
};

fragment main0_out main0(main0_in in [[stage_in]], constant buffer_t& buffer, texture2d<float> inputTexture [[texture(0)]], texture2d<float> inputTexture1 [[texture(1)]], sampler inputTextureSmplr [[sampler(0)]], sampler inputTexture1Smplr [[sampler(1)]])
{
    main0_out out = {};
    out.gl_FragColor = mix(inputTexture.sample(inputTextureSmplr, in.uv0), inputTexture1.sample(inputTexture1Smplr, in.uv0), float4(buffer.mixImgIns));
    return out;
}

