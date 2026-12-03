#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

struct buffer_t
{
    float RadiusY;
    float LutIntensity;
    float SigmaY;
    float Dy;
    float Threshold;
    float SharpenIntensity;
};

struct main0_out
{
    float4 FragColor [[color(0)]];
};

struct main0_in
{
    float2 uv0 [[user(uv0)]];
};

fragment main0_out main0(main0_in in [[stage_in]], constant buffer_t& buffer, texture2d<float> u_inputTexture [[texture(0)]], texture2d<float> u_albedo [[texture(1)]], texture2d<float> u_lut [[texture(2)]], sampler u_inputTextureSmplr [[sampler(0)]], sampler u_albedoSmplr [[sampler(1)]], sampler u_lutSmplr [[sampler(2)]])
{
    main0_out out = {};
    do
    {
        float4 _163 = u_inputTexture.sample(u_inputTextureSmplr, in.uv0);
        if (buffer.RadiusY < 9.9999997473787516355514526367188e-06)
        {
            float _315 = _163.z * 63.0;
            float _317 = floor(_315);
            float _319 = floor(_317 * 0.125);
            float _329 = ceil(_315);
            float _331 = floor(_329 * 0.125);
            float _346 = _163.x;
            float _356 = _163.y;
            out.FragColor = fast::clamp(mix(_163, float4(mix(u_lut.sample(u_lutSmplr, float2(fma(0.123046875, _346, fma(fma(-_319, 8.0, _317), 0.125, 0.0009765625)), fma(0.123046875, _356, fma(_319, 0.125, 0.0009765625)))), u_lut.sample(u_lutSmplr, float2(fma(0.123046875, _346, fma(fma(-_331, 8.0, _329), 0.125, 0.0009765625)), fma(0.123046875, _356, fma(_331, 0.125, 0.0009765625)))), float4(fract(_315))).xyz, _163.w), float4(buffer.LutIntensity)), float4(0.0), float4(1.0));
            break;
        }
        float _199 = -buffer.RadiusY;
        float4 _589;
        float _590;
        float2 _597;
        _597 = in.uv0;
        _590 = 0.0;
        _589 = float4(0.0);
        float2 _551;
        float4 _603;
        float _604;
        for (float _588 = _199; _588 <= (buffer.RadiusY + 9.9999997473787516355514526367188e-06); _597 = _551, _590 = _604, _589 = _603, _588 += buffer.Dy)
        {
            float _214 = in.uv0.y + _588;
            _551 = _597;
            _551.y = _214;
            bool _218 = _214 >= 0.0;
            bool _224;
            if (_218)
            {
                _224 = _214 <= 1.0;
            }
            else
            {
                _224 = _218;
            }
            if (_224)
            {
                float _416 = exp((((-0.5) * _588) * _588) / (buffer.SigmaY * buffer.SigmaY));
                _604 = _590 + _416;
                _603 = _589 + (u_albedo.sample(u_albedoSmplr, _551) * _416);
            }
            else
            {
                _604 = _590;
                _603 = _589;
            }
        }
        float4 _255 = _163 - (_589 / float4(_590));
        float3 _275 = fma(smoothstep(float4(9.9999997473787516355514526367188e-06), float4(buffer.Threshold), abs(_255)).xyz * buffer.SharpenIntensity, _255.xyz, _163.xyz);
        float4 _555 = _163;
        _555.x = _275.x;
        float4 _557 = _555;
        _557.y = _275.y;
        float4 _559 = _557;
        _559.z = _275.z;
        float4 _285 = fast::clamp(_559, float4(0.0), float4(1.0));
        float _432 = _285.z * 63.0;
        float _434 = floor(_432);
        float _436 = floor(_434 * 0.125);
        float _446 = ceil(_432);
        float _448 = floor(_446 * 0.125);
        float _463 = _285.x;
        float _473 = _285.y;
        out.FragColor = fast::clamp(mix(_285, float4(mix(u_lut.sample(u_lutSmplr, float2(fma(0.123046875, _463, fma(fma(-_436, 8.0, _434), 0.125, 0.0009765625)), fma(0.123046875, _473, fma(_436, 0.125, 0.0009765625)))), u_lut.sample(u_lutSmplr, float2(fma(0.123046875, _463, fma(fma(-_448, 8.0, _446), 0.125, 0.0009765625)), fma(0.123046875, _473, fma(_448, 0.125, 0.0009765625)))), float4(fract(_432))).xyz, _285.w), float4(buffer.LutIntensity)), float4(0.0), float4(1.0));
        break;
    } while(false);
    return out;
}

