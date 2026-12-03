#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

struct buffer_t
{
    float progress;
};

struct main0_out
{
    float4 gl_FragColor [[color(0)]];
};

struct main0_in
{
    float2 texCoord [[user(texCoord)]];
};

fragment main0_out main0(main0_in in [[stage_in]], constant buffer_t& buffer, texture2d<float> TexA [[texture(0)]], texture2d<float> TexB [[texture(1)]], sampler TexASmplr [[sampler(0)]], sampler TexBSmplr [[sampler(1)]])
{
    main0_out out = {};
    float4 _29 = TexA.sample(TexASmplr, in.texCoord);
    float4 _33 = TexB.sample(TexBSmplr, in.texCoord);
    if (fast::clamp(buffer.progress, 0.0, 1.0) <= 0.5)
    {
        out.gl_FragColor = _29;
    }
    else
    {
        out.gl_FragColor = _33;
    }
    out.gl_FragColor.w = 1.0;
    return out;
}

