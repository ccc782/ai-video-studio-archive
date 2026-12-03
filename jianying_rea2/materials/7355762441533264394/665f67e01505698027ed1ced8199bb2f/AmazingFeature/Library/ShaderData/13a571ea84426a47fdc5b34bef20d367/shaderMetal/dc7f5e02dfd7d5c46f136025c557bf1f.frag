#pragma clang diagnostic ignored "-Wmissing-prototypes"

#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

// Implementation of the GLSL mod() function, which is slightly different than Metal fmod()
template<typename Tx, typename Ty>
inline Tx mod(Tx x, Ty y)
{
    return x - y * floor(x / y);
}

struct buffer_t
{
    float u_colorPhase;
    float u_colorLoops;
    float u_midpoint;
    int u_glowColors;
    float3 u_colorA;
    float3 u_colorB;
    int u_show;
    float u_intensity;
    int u_blendMode;
};

struct main0_out
{
    float4 gl_FragColor [[color(0)]];
};

struct main0_in
{
    float2 uv0 [[user(locn0)]];
};

fragment main0_out main0(main0_in in [[stage_in]], constant buffer_t& buffer, texture2d<float> u_inputTexture [[texture(0)]], texture2d<float> u_blurTexture [[texture(1)]], sampler u_inputTextureSmplr [[sampler(0)]], sampler u_blurTextureSmplr [[sampler(1)]])
{
    main0_out out = {};
    do
    {
        float4 _243 = u_inputTexture.sample(u_inputTextureSmplr, in.uv0);
        float4 _248 = u_blurTexture.sample(u_blurTextureSmplr, in.uv0);
        if (buffer.u_show == 1)
        {
            out.gl_FragColor = _248;
            break;
        }
        float4 _671;
        do
        {
            if (buffer.u_glowColors < 1)
            {
                _671 = _248;
                break;
            }
            if (buffer.u_glowColors == 1)
            {
                float _669;
                do
                {
                    float _503 = mod(_248.x + buffer.u_colorPhase, 1.0099999904632568359375);
                    float _510 = fma(-_503, buffer.u_colorLoops, ceil(_503 * buffer.u_colorLoops));
                    if (buffer.u_midpoint == 0.5)
                    {
                        _669 = _510;
                        break;
                    }
                    float _517 = fast::clamp(buffer.u_midpoint, 0.00999999977648258209228515625, 0.9900000095367431640625);
                    float _530 = _510 / fast::max(2.0 * _517, 9.9999997473787516355514526367188e-05);
                    if (_530 < 0.5)
                    {
                        _669 = fast::clamp(_530, 0.0, 0.5);
                        break;
                    }
                    _669 = fast::clamp(((_510 - 1.0) / (2.0 * fast::max(1.0 - _517, 9.9999997473787516355514526367188e-05))) + 1.0, 0.5, 1.0);
                    break;
                } while(false);
                float3 _456 = mix(buffer.u_colorA, buffer.u_colorB, float3(_669)) * _248.w;
                float4 _611 = _248;
                _611.x = _456.x;
                float4 _613 = _611;
                _613.y = _456.y;
                float4 _615 = _613;
                _615.z = _456.z;
                _671 = _615;
                break;
            }
            else
            {
                if (buffer.u_glowColors == 2)
                {
                    float _563 = fma(mod(mod(_248.x + buffer.u_colorPhase, 1.0), 1.0 / buffer.u_colorLoops) * buffer.u_colorLoops, 2.0, -1.0);
                    float _607 = fma(buffer.u_midpoint, 0.7999999523162841796875, 0.100000001490116119384765625);
                    float _667;
                    if (_607 <= 0.5)
                    {
                        _667 = 0.5 * (1.0 + cos(3.141592502593994140625 * pow(abs(_563), 2.0 * _607)));
                    }
                    else
                    {
                        _667 = fma(-0.5, 1.0 + cos(3.141592502593994140625 * pow(1.0 - abs(_563), 2.0 * (1.0 - _607))), 1.0);
                    }
                    float3 _478 = mix(buffer.u_colorB, buffer.u_colorA, float3(_667)) * _248.w;
                    float4 _619 = _248;
                    _619.x = _478.x;
                    float4 _621 = _619;
                    _621.y = _478.y;
                    float4 _623 = _621;
                    _623.z = _478.z;
                    _671 = _623;
                    break;
                }
            }
            _671 = _248;
            break;
        } while(false);
        float4 _265 = _671 * buffer.u_intensity;
        float _267 = _265.w;
        float4 _672;
        if (_267 > 1.0)
        {
            _672 = _265 / float4(_267);
        }
        else
        {
            _672 = _265;
        }
        if ((buffer.u_show == 2) || (buffer.u_blendMode == 6))
        {
            out.gl_FragColor = _672;
            break;
        }
        float4 _673;
        float4 _678;
        if (buffer.u_blendMode == 1)
        {
            float4 _297 = (float4(1.0) - _248) + _672;
            float3 _302 = _297.xyz * _243.xyz;
            float4 _627 = _243;
            _627.x = _302.x;
            float4 _629 = _627;
            _629.y = _302.y;
            float4 _631 = _629;
            _631.z = _302.z;
            _678 = _631;
            _673 = _297;
        }
        else
        {
            float4 _679;
            if (buffer.u_blendMode == 2)
            {
                float3 _319 = abs(_672.xyz - _243.xyz);
                float4 _633 = _243;
                _633.x = _319.x;
                float4 _635 = _633;
                _635.y = _319.y;
                float4 _637 = _635;
                _637.z = _319.z;
                _679 = _637;
            }
            else
            {
                float4 _680;
                if (buffer.u_blendMode == 3)
                {
                    float3 _336 = fast::max(_672.xyz, _243.xyz);
                    float4 _639 = _243;
                    _639.x = _336.x;
                    float4 _641 = _639;
                    _641.y = _336.y;
                    float4 _643 = _641;
                    _643.z = _336.z;
                    _680 = _643;
                }
                else
                {
                    float4 _681;
                    if (buffer.u_blendMode == 4)
                    {
                        float3 _352 = _243.xyz;
                        float3 _359 = fma(-_672.xyz, _352, _672.xyz + _352);
                        float4 _645 = _243;
                        _645.x = _359.x;
                        float4 _647 = _645;
                        _647.y = _359.y;
                        float4 _649 = _647;
                        _649.z = _359.z;
                        _681 = _649;
                    }
                    else
                    {
                        float4 _682;
                        if (buffer.u_blendMode == 5)
                        {
                            float3 _373 = _243.xyz;
                            float3 _383 = fma(-(_373 * 2.0), _672.xyz, _373 + _672.xyz);
                            float4 _651 = _243;
                            _651.x = _383.x;
                            float4 _653 = _651;
                            _653.y = _383.y;
                            float4 _655 = _653;
                            _655.z = _383.z;
                            _682 = _655;
                        }
                        else
                        {
                            float3 _395 = _672.xyz + _243.xyz;
                            float4 _657 = _243;
                            _657.x = _395.x;
                            float4 _659 = _657;
                            _659.y = _395.y;
                            float4 _661 = _659;
                            _661.z = _395.z;
                            _682 = _661;
                        }
                        _681 = _682;
                    }
                    _680 = _681;
                }
                _679 = _680;
            }
            _678 = _679;
            _673 = _672;
        }
        float4 _666 = _678;
        _666.w = fma(1.0 - _673.w, _243.w, _673.w);
        out.gl_FragColor = _666;
        break;
    } while(false);
    return out;
}

