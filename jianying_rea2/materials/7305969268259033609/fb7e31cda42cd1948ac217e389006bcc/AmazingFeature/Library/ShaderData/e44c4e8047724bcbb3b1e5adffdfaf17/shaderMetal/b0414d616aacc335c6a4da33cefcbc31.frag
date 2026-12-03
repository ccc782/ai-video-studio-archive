#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

struct buffer_t
{
    float reset;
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
    out.gl_FragColor = inputTexture.sample(inputTextureSmplr, in.uv0);
    if (buffer.reset > 0.5)
    {
        out.gl_FragColor = inputTexture1.sample(inputTexture1Smplr, in.uv0);
    }
    return out;
}

