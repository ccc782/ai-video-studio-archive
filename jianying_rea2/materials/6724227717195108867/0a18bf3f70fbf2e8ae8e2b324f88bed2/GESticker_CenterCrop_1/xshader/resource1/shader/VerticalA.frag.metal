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

fragment main0_out main0(main0_in in [[stage_in]], constant buffer_t& buffer, texture2d<float> inputImageTexture [[texture(0)]], sampler inputImageTextureSmplr [[sampler(0)]])
{
    main0_out out = {};
    float _133;
    if (buffer.progress < 0.5)
    {
        _133 = ((((16.0 * buffer.progress) * buffer.progress) * buffer.progress) * buffer.progress) * buffer.progress;
    }
    else
    {
        float _113 = buffer.progress - 1.0;
        _133 = fma((((16.0 * _113) * _113) * _113) * _113, _113, 1.0);
    }
    float _74 = in.texCoord.x + fast::clamp(_133 * 2.0, 0.0, 1.0);
    float2 _128 = in.texCoord;
    _128.x = _74;
    float2 _134;
    if (_74 > 1.0)
    {
        float2 _132 = _128;
        _132.x = 2.0 - _74;
        _134 = _132;
    }
    else
    {
        _134 = _128;
    }
    out.gl_FragColor = inputImageTexture.sample(inputImageTextureSmplr, _134);
    return out;
}

