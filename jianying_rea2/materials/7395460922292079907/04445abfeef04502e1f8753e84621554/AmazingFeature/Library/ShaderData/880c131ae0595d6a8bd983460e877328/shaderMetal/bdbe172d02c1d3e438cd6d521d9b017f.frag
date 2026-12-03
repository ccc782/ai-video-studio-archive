#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

struct buffer_t
{
    int baseTexWidth;
    int baseTexHeight;
    float2 fullBlendTexSize;
};

struct main0_out
{
    float4 gl_FragColor [[color(0)]];
};

struct main0_in
{
    float2 uv0 [[user(uv0)]];
};

fragment main0_out main0(main0_in in [[stage_in]], constant buffer_t& buffer, texture2d<float> inputImageTexture [[texture(0)]], texture2d<float> _MainTex [[texture(1)]], sampler inputImageTextureSmplr [[sampler(0)]], sampler _MainTexSmplr [[sampler(1)]])
{
    main0_out out = {};
    float _105 = float(buffer.baseTexWidth);
    float _108 = float(buffer.baseTexHeight);
    float2 _109 = float2(_105, _108);
    float _231;
    if ((_108 / _105) >= (buffer.fullBlendTexSize.y / buffer.fullBlendTexSize.x))
    {
        _231 = _108 / buffer.fullBlendTexSize.y;
    }
    else
    {
        _231 = _105 / buffer.fullBlendTexSize.x;
    }
    float4 _150 = inputImageTexture.sample(inputImageTextureSmplr, in.uv0);
    float2 _222 = (fma(in.uv0, _109, -(_109 * 0.5)) / (buffer.fullBlendTexSize * _231)) + float2(0.5);
    bool _189 = all(float2(0.0) < _222);
    bool _195;
    if (_189)
    {
        _195 = all(_222 < float2(1.0));
    }
    else
    {
        _195 = _189;
    }
    float4 _233;
    if (_195)
    {
        float2 _230 = _222;
        _230.y = 1.0 - _222.y;
        _233 = _MainTex.sample(_MainTexSmplr, _230);
    }
    else
    {
        _233 = _150;
    }
    out.gl_FragColor = _233;
    return out;
}

