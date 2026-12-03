#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

struct buffer_t
{
    float glowFromAlpha;
    float threshold;
    float3 color;
};

constant float4 _237 = {};

struct main0_out
{
    float4 gl_FragColor [[color(0)]];
};

struct main0_in
{
    float2 uv0 [[user(uv0)]];
};

fragment main0_out main0(main0_in in [[stage_in]], constant buffer_t& buffer, texture2d<float> inputTexture [[texture(0)]], sampler inputTextureSmplr [[sampler(0)]])
{
    main0_out out = {};
    float4 _44 = inputTexture.sample(inputTextureSmplr, in.uv0);
    float _48 = _44.w;
    float3 _55 = _44.xyz / float3(_48 + 9.9999997473787516355514526367188e-05);
    float4 _214 = _237;
    _214.x = _55.x;
    float4 _216 = _214;
    _216.y = _55.y;
    float4 _218 = _216;
    _218.z = _55.z;
    float3 _72 = mix(_218.xyz, float3(1.0), float3(buffer.glowFromAlpha));
    float _74 = _72.x;
    float4 _220 = _237;
    _220.x = _74;
    float _76 = _72.y;
    float4 _222 = _220;
    _222.y = _76;
    float _78 = _72.z;
    float4 _224 = _222;
    _224.z = _78;
    float _86 = buffer.threshold + buffer.color.x;
    float _232;
    if (_74 <= _86)
    {
        _232 = 0.0;
    }
    else
    {
        _232 = (_74 - _86) / (1.0 - _86);
    }
    float _96 = buffer.threshold + buffer.color.y;
    float _233;
    if (_76 <= _96)
    {
        _233 = 0.0;
    }
    else
    {
        _233 = (_76 - _96) / (1.0 - _96);
    }
    float _106 = buffer.threshold + buffer.color.z;
    float _234;
    if (_78 <= _106)
    {
        _234 = 0.0;
    }
    else
    {
        _234 = (_78 - _106) / (1.0 - _106);
    }
    float _235;
    if (_48 <= buffer.threshold)
    {
        _235 = 0.0;
    }
    else
    {
        _235 = (_48 - buffer.threshold) / (1.0 - buffer.threshold);
    }
    out.gl_FragColor = float4(_224.xyz * (((_232 + _233) + _234) / fast::max((_74 + _76) + _78, 9.9999999747524270787835121154785e-07)), 1.0) * _235;
    return out;
}

