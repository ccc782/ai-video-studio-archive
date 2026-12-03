#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

struct buffer_t
{
    float glowFromAlpha;
    float threshold;
    float3 color;
};

constant float4 _219 = {};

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
    float _57 = _44.w;
    float3 _58 = mix(_44.xyz, float3(1.0), float3(buffer.glowFromAlpha)) * _57;
    float _61 = _58.x;
    float4 _202 = _219;
    _202.x = _61;
    float _64 = _58.y;
    float4 _204 = _202;
    _204.y = _64;
    float _67 = _58.z;
    float4 _206 = _204;
    _206.z = _67;
    float _75 = buffer.threshold + buffer.color.x;
    float _214;
    if (_61 <= _75)
    {
        _214 = 0.0;
    }
    else
    {
        _214 = (_61 - _75) / (1.0 - _75);
    }
    float _85 = buffer.threshold + buffer.color.y;
    float _215;
    if (_64 <= _85)
    {
        _215 = 0.0;
    }
    else
    {
        _215 = (_64 - _85) / (1.0 - _85);
    }
    float _95 = buffer.threshold + buffer.color.z;
    float _216;
    if (_67 <= _95)
    {
        _216 = 0.0;
    }
    else
    {
        _216 = (_67 - _95) / (1.0 - _95);
    }
    float _217;
    if (_57 <= buffer.threshold)
    {
        _217 = 0.0;
    }
    else
    {
        _217 = (_57 - buffer.threshold) / (1.0 - buffer.threshold);
    }
    out.gl_FragColor = float4(_206.xyz * (((_214 + _215) + _216) / fast::max((_61 + _64) + _67, 9.9999999747524270787835121154785e-07)), _217);
    return out;
}

