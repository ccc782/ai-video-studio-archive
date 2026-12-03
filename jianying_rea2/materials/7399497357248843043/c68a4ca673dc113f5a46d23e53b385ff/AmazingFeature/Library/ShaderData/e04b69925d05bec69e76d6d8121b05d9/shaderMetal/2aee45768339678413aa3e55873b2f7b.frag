#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

struct buffer_t
{
    float RadiusX;
    int Exponent;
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

fragment main0_out main0(main0_in in [[stage_in]], constant buffer_t& buffer, texture2d<float> u_albedo [[texture(0)]], sampler u_albedoSmplr [[sampler(0)]])
{
    main0_out out = {};
    do
    {
        float4 _22 = u_albedo.sample(u_albedoSmplr, in.uv0);
        if (buffer.RadiusX < 9.9999997473787516355514526367188e-06)
        {
            out.FragColor = _22;
            break;
        }
        float4 _211;
        float _213;
        if (buffer.Exponent == 2)
        {
            float _49 = -buffer.RadiusX;
            float4 _212;
            float _214;
            _214 = 0.0;
            _212 = float4(0.0);
            float4 _221;
            float _222;
            for (float _210 = _49; _210 <= (buffer.RadiusX + 9.9999997473787516355514526367188e-06); _214 = _222, _212 = _221, _210 += buffer.Dx)
            {
                float2 _65 = in.uv0 + float2(_210, 0.0);
                float _69 = _65.x;
                bool _70 = _69 >= 0.0;
                bool _77;
                if (_70)
                {
                    _77 = _69 <= 1.0;
                }
                else
                {
                    _77 = _70;
                }
                if (_77)
                {
                    float4 _83 = u_albedo.sample(u_albedoSmplr, _65);
                    float _87 = _83.x;
                    float _97 = _83.y;
                    float _107 = _83.z;
                    _222 = _214 + 1.0;
                    _221 = float4(fma(_87, _87, _212.x), fma(_97, _97, _212.y), fma(_107, _107, _212.z), _212.w + _83.w);
                }
                else
                {
                    _222 = _214;
                    _221 = _212;
                }
            }
            _213 = _214;
            _211 = _212;
        }
        else
        {
            float _129 = -buffer.RadiusX;
            float _205;
            float4 _207;
            _207 = float4(0.0);
            _205 = 0.0;
            float _219;
            float4 _220;
            for (float _203 = _129; _203 <= (buffer.RadiusX + 9.9999997473787516355514526367188e-06); _207 = _220, _205 = _219, _203 += buffer.Dx)
            {
                float2 _144 = in.uv0 + float2(_203, 0.0);
                float _146 = _144.x;
                bool _147 = _146 >= 0.0;
                bool _153;
                if (_147)
                {
                    _153 = _146 <= 1.0;
                }
                else
                {
                    _153 = _147;
                }
                if (_153)
                {
                    _220 = _207 + u_albedo.sample(u_albedoSmplr, _144);
                    _219 = _205 + 1.0;
                }
                else
                {
                    _220 = _207;
                    _219 = _205;
                }
            }
            _213 = _205;
            _211 = _207;
        }
        out.FragColor = fast::clamp(_211 / float4(_213), float4(0.0), float4(1.0));
        break;
    } while(false);
    return out;
}

