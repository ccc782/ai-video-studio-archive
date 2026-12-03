#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

struct buffer_t
{
    int baseTexWidth;
    int baseTexHeight;
    float grid_num;
};

struct main0_out
{
    float4 gl_FragColor [[color(0)]];
};

struct main0_in
{
    float2 uv0 [[user(uv0)]];
};

fragment main0_out main0(main0_in in [[stage_in]], constant buffer_t& buffer, texture2d<float> inputImageTexture [[texture(0)]], sampler inputImageTextureSmplr [[sampler(0)]])
{
    main0_out out = {};
    float2 _281;
    if (buffer.baseTexWidth < buffer.baseTexHeight)
    {
        float _168 = float(buffer.baseTexWidth) / buffer.grid_num;
        float _170 = float(buffer.baseTexHeight);
        float _172 = _170 / _168;
        float _187 = in.uv0.y - ((fma(-floor(_172), _168, _170) * 0.5) / _170);
        float2 _271 = float2((floor(in.uv0.x * buffer.grid_num) / buffer.grid_num) + (0.5 / buffer.grid_num), _187);
        _271.y = (floor(_187 * _172) / _172) + (0.5 / _172);
        _281 = _271;
    }
    else
    {
        float _215 = float(buffer.baseTexHeight) / buffer.grid_num;
        float _217 = float(buffer.baseTexWidth);
        float _219 = _217 / _215;
        _281 = float2((floor((in.uv0.x - ((fma(-floor(_219), _215, _217) * 0.5) / _217)) * _219) / _219) + (0.5 / _219), (floor(in.uv0.y * buffer.grid_num) / buffer.grid_num) + (0.5 / buffer.grid_num));
    }
    out.gl_FragColor = inputImageTexture.sample(inputImageTextureSmplr, _281);
    return out;
}

