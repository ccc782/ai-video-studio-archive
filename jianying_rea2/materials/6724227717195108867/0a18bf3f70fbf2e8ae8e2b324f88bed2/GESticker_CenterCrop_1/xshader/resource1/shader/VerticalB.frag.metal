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

fragment main0_out main0(main0_in in [[stage_in]], constant buffer_t& buffer, texture2d<float> inputImageTexture2 [[texture(0)]], sampler inputImageTexture2Smplr [[sampler(0)]])
{
    main0_out out = {};
    float _142;
    if (buffer.progress < 0.5)
    {
        _142 = ((((16.0 * buffer.progress) * buffer.progress) * buffer.progress) * buffer.progress) * buffer.progress;
    }
    else
    {
        float _119 = buffer.progress - 1.0;
        _142 = fma((((16.0 * _119) * _119) * _119) * _119, _119, 1.0);
    }
    float _76 = fma(fast::clamp(_142, 0.5, 1.0) - 0.5, 2.0, in.texCoord.x);
    float2 _134 = in.texCoord;
    _134.x = _76;
    float2 _144;
    if (_76 > 1.0)
    {
        float2 _138 = _134;
        _138.x = 2.0 - _76;
        _144 = _138;
    }
    else
    {
        _144 = _134;
    }
    float2 _141 = _144;
    _141.x = 1.0 - _144.x;
    out.gl_FragColor = inputImageTexture2.sample(inputImageTexture2Smplr, _141);
    return out;
}

