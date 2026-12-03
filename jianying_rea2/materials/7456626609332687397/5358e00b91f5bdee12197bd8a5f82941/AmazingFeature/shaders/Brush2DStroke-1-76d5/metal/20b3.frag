#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

struct buffer_t
{
    int brushMode;
};

struct main0_out
{
    float4 gl_FragColor [[color(0)]];
};

struct main0_in
{
    float2 v_texcoord [[user(v_texcoord)]];
};

fragment main0_out main0(main0_in in [[stage_in]], constant buffer_t& buffer, texture2d<float> strokeTexture [[texture(0)]], texture2d<float> layerTexture [[texture(1)]], sampler strokeTextureSmplr [[sampler(0)]], sampler layerTextureSmplr [[sampler(1)]])
{
    main0_out out = {};
    float4 simpleMask = strokeTexture.sample(strokeTextureSmplr, in.v_texcoord);
    float4 layerColor = layerTexture.sample(layerTextureSmplr, in.v_texcoord);
    float alpha = fast::max(layerColor.x, simpleMask.x);
    if (alpha > 0.001000000047497451305389404296875)
    {
        if (buffer.brushMode == 1)
        {
            out.gl_FragColor = float4(0.681999981403350830078125, 0.10999999940395355224609375, 0.10999999940395355224609375, 0.20000000298023223876953125);
        }
        else
        {
            out.gl_FragColor = float4(0.0, 0.757000029087066650390625, 0.80400002002716064453125, 0.20000000298023223876953125);
        }
    }
    else
    {
        out.gl_FragColor = float4(0.0);
    }
    return out;
}

