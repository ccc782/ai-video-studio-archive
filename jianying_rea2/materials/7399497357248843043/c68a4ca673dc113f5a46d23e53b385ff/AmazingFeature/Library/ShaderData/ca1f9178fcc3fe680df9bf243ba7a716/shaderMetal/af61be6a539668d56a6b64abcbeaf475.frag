#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

struct buffer_t
{
    float RadiusX;
    float SigmaX;
    float Dx;
};

struct main0_out
{
    float4 FragColor [[color(0)]];
};

struct main0_in
{
    float2 uv0 [[user(uv0)]];
};

fragment main0_out main0(main0_in in [[stage_in]], constant buffer_t& buffer, texture2d<float> u_inputTexture [[texture(0)]], sampler u_inputTextureSmplr [[sampler(0)]])
{
    main0_out out = {};
    do
    {
        float4 _41 = u_inputTexture.sample(u_inputTextureSmplr, in.uv0);
        if (buffer.RadiusX < 9.9999997473787516355514526367188e-06)
        {
            out.FragColor = _41;
            break;
        }
        float _63 = -buffer.RadiusX;
        float4 _147;
        float _148;
        float2 _149;
        _149 = in.uv0;
        _148 = 0.0;
        _147 = float4(0.0);
        float2 _143;
        float4 _155;
        float _156;
        for (float _146 = _63; _146 <= (buffer.RadiusX + 9.9999997473787516355514526367188e-06); _149 = _143, _148 = _156, _147 = _155, _146 += buffer.Dx)
        {
            float _80 = in.uv0.x + _146;
            _143 = _149;
            _143.x = _80;
            bool _84 = _80 >= 0.0;
            bool _91;
            if (_84)
            {
                _91 = _80 <= 1.0;
            }
            else
            {
                _91 = _84;
            }
            if (_91)
            {
                float _140 = exp((((-0.5) * _146) * _146) / (buffer.SigmaX * buffer.SigmaX));
                _156 = _148 + _140;
                _155 = _147 + (u_inputTexture.sample(u_inputTextureSmplr, _143) * _140);
            }
            else
            {
                _156 = _148;
                _155 = _147;
            }
        }
        out.FragColor = fast::clamp(_147 / float4(_148), float4(0.0), float4(1.0));
        break;
    } while(false);
    return out;
}

