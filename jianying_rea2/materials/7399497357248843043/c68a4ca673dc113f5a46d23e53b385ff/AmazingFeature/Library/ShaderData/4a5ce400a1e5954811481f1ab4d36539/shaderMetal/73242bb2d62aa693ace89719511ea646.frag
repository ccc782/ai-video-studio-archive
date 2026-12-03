#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

struct buffer_t
{
    float RadiusY;
    float Dy;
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
        if (buffer.RadiusY < 9.9999997473787516355514526367188e-06)
        {
            out.FragColor = _22;
            break;
        }
        float _41 = -buffer.RadiusY;
        float4 _101;
        float _102;
        _102 = 0.0;
        _101 = float4(0.0);
        float4 _107;
        float _108;
        for (float _100 = _41; _100 <= (buffer.RadiusY + 9.9999997473787516355514526367188e-06); _102 = _108, _101 = _107, _100 += buffer.Dy)
        {
            float2 _57 = in.uv0 + float2(0.0, _100);
            float _61 = _57.y;
            bool _62 = _61 >= 0.0;
            bool _69;
            if (_62)
            {
                _69 = _61 <= 1.0;
            }
            else
            {
                _69 = _62;
            }
            if (_69)
            {
                _108 = _102 + 1.0;
                _107 = _101 + u_albedo.sample(u_albedoSmplr, _57);
            }
            else
            {
                _108 = _102;
                _107 = _101;
            }
        }
        out.FragColor = fast::clamp(_101 / float4(_102), float4(0.0), float4(1.0));
        break;
    } while(false);
    return out;
}

