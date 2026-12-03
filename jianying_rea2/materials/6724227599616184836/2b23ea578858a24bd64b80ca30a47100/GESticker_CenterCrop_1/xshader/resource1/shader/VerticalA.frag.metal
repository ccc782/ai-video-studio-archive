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
    float _134;
    if (buffer.progress < 0.5)
    {
        _134 = ((((16.0 * buffer.progress) * buffer.progress) * buffer.progress) * buffer.progress) * buffer.progress;
    }
    else
    {
        float _117 = buffer.progress - 1.0;
        _134 = fma((((16.0 * _117) * _117) * _117) * _117, _117, 1.0);
    }
    float _58 = fast::clamp(_134 * 2.0, 0.0, 1.0);
    float2 _135;
    if (in.texCoord.x <= _58)
    {
        float2 _131 = in.texCoord;
        _131.x = _58 - in.texCoord.x;
        _135 = _131;
    }
    else
    {
        float2 _133 = in.texCoord;
        _133.x = in.texCoord.x - _58;
        _135 = _133;
    }
    out.gl_FragColor = inputImageTexture.sample(inputImageTextureSmplr, _135);
    return out;
}

