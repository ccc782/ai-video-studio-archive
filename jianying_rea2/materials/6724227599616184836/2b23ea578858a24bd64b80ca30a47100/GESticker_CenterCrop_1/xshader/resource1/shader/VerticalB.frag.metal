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
    float _143;
    if (buffer.progress < 0.5)
    {
        _143 = ((((16.0 * buffer.progress) * buffer.progress) * buffer.progress) * buffer.progress) * buffer.progress;
    }
    else
    {
        float _123 = buffer.progress - 1.0;
        _143 = fma((((16.0 * _123) * _123) * _123) * _123, _123, 1.0);
    }
    float _61 = fast::clamp(_143, 0.5, 1.0);
    float _68 = _61 - 0.5;
    float2 _145;
    if (in.texCoord.x < (_68 * 2.0))
    {
        float2 _137 = in.texCoord;
        _137.x = fma(_68, 2.0, -in.texCoord.x);
        _145 = _137;
    }
    else
    {
        float2 _139 = in.texCoord;
        _139.x = fma(0.5 - _61, 2.0, in.texCoord.x);
        _145 = _139;
    }
    float2 _142 = _145;
    _142.x = 1.0 - _145.x;
    out.gl_FragColor = inputImageTexture2.sample(inputImageTexture2Smplr, _142);
    return out;
}

