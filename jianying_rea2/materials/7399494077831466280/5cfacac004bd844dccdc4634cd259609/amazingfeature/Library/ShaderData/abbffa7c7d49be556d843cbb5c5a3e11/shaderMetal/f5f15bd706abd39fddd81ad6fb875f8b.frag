#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

struct buffer_t
{
    float alphaFactor;
    int blendMode;
};

constant float3 _4960 = {};
constant float3 _5211 = {};

struct main0_out
{
    float4 gl_FragColor [[color(0)]];
};

struct main0_in
{
    float2 uv0 [[user(uv0)]];
};

fragment main0_out main0(main0_in in [[stage_in]], constant buffer_t& buffer, texture2d<float> _MainTex [[texture(0)]], texture2d<float> inputImageTexture [[texture(1)]], sampler _MainTexSmplr [[sampler(0)]], sampler inputImageTextureSmplr [[sampler(1)]])
{
    main0_out out = {};
    do
    {
        float4 _1651 = _MainTex.sample(_MainTexSmplr, in.uv0);
        float4 _1656 = _1651 * buffer.alphaFactor;
        int _4958;
        if (buffer.blendMode >= 1000)
        {
            if (_1656.w == 0.0)
            {
                out.gl_FragColor = _1656;
                break;
            }
            _4958 = buffer.blendMode - 1000;
        }
        else
        {
            _4958 = buffer.blendMode;
        }
        float4 _1682 = inputImageTexture.sample(inputImageTextureSmplr, in.uv0);
        float _1687 = _1656.w;
        float3 _1692 = fast::clamp(_1656.xyz * (1.0 / _1687), float3(0.0), float3(1.0));
        float3 _1695 = _1682.xyz;
        float3 _5167;
        do
        {
            if (_4958 == 1)
            {
                _5167 = fast::min(_1695 + _1692, float3(1.0)) * 1.0;
                break;
            }
            else
            {
                if (_4958 == 2)
                {
                    _5167 = ((_1695 + _1692) * float3(0.5)) * 1.0;
                    break;
                }
                else
                {
                    if (_4958 == 3)
                    {
                        float _2192 = _1692.x;
                        float _5164;
                        if (_2192 == 0.0)
                        {
                            _5164 = _2192;
                        }
                        else
                        {
                            _5164 = fast::max(1.0 - ((1.0 - _1682.x) / _2192), 0.0);
                        }
                        float _2197 = _1692.y;
                        float _5165;
                        if (_2197 == 0.0)
                        {
                            _5165 = _2197;
                        }
                        else
                        {
                            _5165 = fast::max(1.0 - ((1.0 - _1682.y) / _2197), 0.0);
                        }
                        float _2202 = _1692.z;
                        float _5166;
                        if (_2202 == 0.0)
                        {
                            _5166 = _2202;
                        }
                        else
                        {
                            _5166 = fast::max(1.0 - ((1.0 - _1682.z) / _2202), 0.0);
                        }
                        _5167 = float3(_5164, _5165, _5166) * 1.0;
                        break;
                    }
                    else
                    {
                        if (_4958 == 4)
                        {
                            float _2264 = _1692.x;
                            float _5161;
                            if (_2264 == 1.0)
                            {
                                _5161 = _2264;
                            }
                            else
                            {
                                _5161 = fast::min(_1682.x / (1.0 - _2264), 1.0);
                            }
                            float _2269 = _1692.y;
                            float _5162;
                            if (_2269 == 1.0)
                            {
                                _5162 = _2269;
                            }
                            else
                            {
                                _5162 = fast::min(_1682.y / (1.0 - _2269), 1.0);
                            }
                            float _2274 = _1692.z;
                            float _5163;
                            if (_2274 == 1.0)
                            {
                                _5163 = _2274;
                            }
                            else
                            {
                                _5163 = fast::min(_1682.z / (1.0 - _2274), 1.0);
                            }
                            _5167 = float3(_5161, _5162, _5163) * 1.0;
                            break;
                        }
                        else
                        {
                            if (_4958 == 5)
                            {
                                _5167 = float3(fast::min(_1692.x, _1682.x), fast::min(_1692.y, _1682.y), fast::min(_1692.z, _1682.z)) * 1.0;
                                break;
                            }
                            else
                            {
                                if (_4958 == 6)
                                {
                                    _5167 = abs(_1695 - _1692) * 1.0;
                                    break;
                                }
                                else
                                {
                                    if (_4958 == 7)
                                    {
                                        _5167 = fma(-(_1695 * 2.0), _1692, _1695 + _1692) * 1.0;
                                        break;
                                    }
                                    else
                                    {
                                        if (_4958 == 8)
                                        {
                                            float _2393 = _1692.x;
                                            float _2395 = _1682.x;
                                            float _5158;
                                            if (_2395 == 1.0)
                                            {
                                                _5158 = _2395;
                                            }
                                            else
                                            {
                                                _5158 = fast::min((_2393 * _2393) / (1.0 - _2395), 1.0);
                                            }
                                            float _2398 = _1692.y;
                                            float _2400 = _1682.y;
                                            float _5159;
                                            if (_2400 == 1.0)
                                            {
                                                _5159 = _2400;
                                            }
                                            else
                                            {
                                                _5159 = fast::min((_2398 * _2398) / (1.0 - _2400), 1.0);
                                            }
                                            float _2403 = _1692.z;
                                            float _2405 = _1682.z;
                                            float _5160;
                                            if (_2405 == 1.0)
                                            {
                                                _5160 = _2405;
                                            }
                                            else
                                            {
                                                _5160 = fast::min((_2403 * _2403) / (1.0 - _2405), 1.0);
                                            }
                                            _5167 = float3(_5158, _5159, _5160) * 1.0;
                                            break;
                                        }
                                        else
                                        {
                                            if (_4958 == 9)
                                            {
                                                float _2468 = _1682.x;
                                                float _2470 = _1692.x;
                                                float _5155;
                                                if (_2468 < 0.5)
                                                {
                                                    _5155 = (2.0 * _2468) * _2470;
                                                }
                                                else
                                                {
                                                    _5155 = fma((1.0 - _2468) * (-2.0), 1.0 - _2470, 1.0);
                                                }
                                                float _2473 = _1682.y;
                                                float _2475 = _1692.y;
                                                float _5156;
                                                if (_2473 < 0.5)
                                                {
                                                    _5156 = (2.0 * _2473) * _2475;
                                                }
                                                else
                                                {
                                                    _5156 = fma((1.0 - _2473) * (-2.0), 1.0 - _2475, 1.0);
                                                }
                                                float _2478 = _1682.z;
                                                float _2480 = _1692.z;
                                                float _5157;
                                                if (_2478 < 0.5)
                                                {
                                                    _5157 = (2.0 * _2478) * _2480;
                                                }
                                                else
                                                {
                                                    _5157 = fma((1.0 - _2478) * (-2.0), 1.0 - _2480, 1.0);
                                                }
                                                _5167 = float3(_5155, _5156, _5157) * 1.0;
                                                break;
                                            }
                                            else
                                            {
                                                if (_4958 == 10)
                                                {
                                                    float _2552 = _1682.x;
                                                    float _2554 = _1692.x;
                                                    float _5148;
                                                    do
                                                    {
                                                        if (_2554 < 0.5)
                                                        {
                                                            float _2582 = 2.0 * _2554;
                                                            float _5147;
                                                            if (_2582 == 0.0)
                                                            {
                                                                _5147 = _2582;
                                                            }
                                                            else
                                                            {
                                                                _5147 = fast::max(1.0 - ((1.0 - _2552) / _2582), 0.0);
                                                            }
                                                            _5148 = (_5147 < 0.5) ? 0.0 : 1.0;
                                                            break;
                                                        }
                                                        else
                                                        {
                                                            float _2590 = _2554 - 0.5;
                                                            float _2591 = 2.0 * _2590;
                                                            float _5146;
                                                            if (_2591 == 1.0)
                                                            {
                                                                _5146 = _2591;
                                                            }
                                                            else
                                                            {
                                                                _5146 = fast::min(_2552 / fma(-2.0, _2590, 1.0), 1.0);
                                                            }
                                                            _5148 = (_5146 < 0.5) ? 0.0 : 1.0;
                                                            break;
                                                        }
                                                    } while(false);
                                                    float _2557 = _1682.y;
                                                    float _2559 = _1692.y;
                                                    float _5151;
                                                    do
                                                    {
                                                        if (_2559 < 0.5)
                                                        {
                                                            float _2646 = 2.0 * _2559;
                                                            float _5150;
                                                            if (_2646 == 0.0)
                                                            {
                                                                _5150 = _2646;
                                                            }
                                                            else
                                                            {
                                                                _5150 = fast::max(1.0 - ((1.0 - _2557) / _2646), 0.0);
                                                            }
                                                            _5151 = (_5150 < 0.5) ? 0.0 : 1.0;
                                                            break;
                                                        }
                                                        else
                                                        {
                                                            float _2654 = _2559 - 0.5;
                                                            float _2655 = 2.0 * _2654;
                                                            float _5149;
                                                            if (_2655 == 1.0)
                                                            {
                                                                _5149 = _2655;
                                                            }
                                                            else
                                                            {
                                                                _5149 = fast::min(_2557 / fma(-2.0, _2654, 1.0), 1.0);
                                                            }
                                                            _5151 = (_5149 < 0.5) ? 0.0 : 1.0;
                                                            break;
                                                        }
                                                    } while(false);
                                                    float _2562 = _1682.z;
                                                    float _2564 = _1692.z;
                                                    float _5154;
                                                    do
                                                    {
                                                        if (_2564 < 0.5)
                                                        {
                                                            float _2710 = 2.0 * _2564;
                                                            float _5153;
                                                            if (_2710 == 0.0)
                                                            {
                                                                _5153 = _2710;
                                                            }
                                                            else
                                                            {
                                                                _5153 = fast::max(1.0 - ((1.0 - _2562) / _2710), 0.0);
                                                            }
                                                            _5154 = (_5153 < 0.5) ? 0.0 : 1.0;
                                                            break;
                                                        }
                                                        else
                                                        {
                                                            float _2718 = _2564 - 0.5;
                                                            float _2719 = 2.0 * _2718;
                                                            float _5152;
                                                            if (_2719 == 1.0)
                                                            {
                                                                _5152 = _2719;
                                                            }
                                                            else
                                                            {
                                                                _5152 = fast::min(_2562 / fma(-2.0, _2718, 1.0), 1.0);
                                                            }
                                                            _5154 = (_5152 < 0.5) ? 0.0 : 1.0;
                                                            break;
                                                        }
                                                    } while(false);
                                                    _5167 = float3(_5148, _5151, _5154) * 1.0;
                                                    break;
                                                }
                                                else
                                                {
                                                    if (_4958 == 11)
                                                    {
                                                        _5167 = float3(fast::max(_1692.x, _1682.x), fast::max(_1692.y, _1682.y), fast::max(_1692.z, _1682.z)) * 1.0;
                                                        break;
                                                    }
                                                    else
                                                    {
                                                        if (_4958 == 12)
                                                        {
                                                            _5167 = fast::max((_1695 + _1692) - float3(1.0), float3(0.0)) * 1.0;
                                                            break;
                                                        }
                                                        else
                                                        {
                                                            if (_4958 == 13)
                                                            {
                                                                _5167 = fast::min(_1695 + _1692, float3(1.0)) * 1.0;
                                                                break;
                                                            }
                                                            else
                                                            {
                                                                if (_4958 == 14)
                                                                {
                                                                    float _2820 = _1682.x;
                                                                    float _2822 = _1692.x;
                                                                    float _5143;
                                                                    if (_2822 < 0.5)
                                                                    {
                                                                        _5143 = fast::max(fma(2.0, _2822, _2820) - 1.0, 0.0);
                                                                    }
                                                                    else
                                                                    {
                                                                        _5143 = fast::min(fma(2.0, _2822 - 0.5, _2820), 1.0);
                                                                    }
                                                                    float _2825 = _1682.y;
                                                                    float _2827 = _1692.y;
                                                                    float _5144;
                                                                    if (_2827 < 0.5)
                                                                    {
                                                                        _5144 = fast::max(fma(2.0, _2827, _2825) - 1.0, 0.0);
                                                                    }
                                                                    else
                                                                    {
                                                                        _5144 = fast::min(fma(2.0, _2827 - 0.5, _2825), 1.0);
                                                                    }
                                                                    float _2830 = _1682.z;
                                                                    float _2832 = _1692.z;
                                                                    float _5145;
                                                                    if (_2832 < 0.5)
                                                                    {
                                                                        _5145 = fast::max(fma(2.0, _2832, _2830) - 1.0, 0.0);
                                                                    }
                                                                    else
                                                                    {
                                                                        _5145 = fast::min(fma(2.0, _2832 - 0.5, _2830), 1.0);
                                                                    }
                                                                    _5167 = float3(_5143, _5144, _5145) * 1.0;
                                                                    break;
                                                                }
                                                                else
                                                                {
                                                                    if (_4958 == 15)
                                                                    {
                                                                        _5167 = (_1695 * _1692) * 1.0;
                                                                        break;
                                                                    }
                                                                    else
                                                                    {
                                                                        if (_4958 == 16)
                                                                        {
                                                                            _5167 = (float3(1.0) - abs((float3(1.0) - _1695) - _1692)) * 1.0;
                                                                            break;
                                                                        }
                                                                        else
                                                                        {
                                                                            if (_4958 == 17)
                                                                            {
                                                                                float _2962 = _1682.x;
                                                                                float _2964 = _1692.x;
                                                                                float _5140;
                                                                                if (_2962 < 0.5)
                                                                                {
                                                                                    _5140 = (2.0 * _2962) * _2964;
                                                                                }
                                                                                else
                                                                                {
                                                                                    _5140 = fma((1.0 - _2962) * (-2.0), 1.0 - _2964, 1.0);
                                                                                }
                                                                                float _2967 = _1682.y;
                                                                                float _2969 = _1692.y;
                                                                                float _5141;
                                                                                if (_2967 < 0.5)
                                                                                {
                                                                                    _5141 = (2.0 * _2967) * _2969;
                                                                                }
                                                                                else
                                                                                {
                                                                                    _5141 = fma((1.0 - _2967) * (-2.0), 1.0 - _2969, 1.0);
                                                                                }
                                                                                float _2972 = _1682.z;
                                                                                float _2974 = _1692.z;
                                                                                float _5142;
                                                                                if (_2972 < 0.5)
                                                                                {
                                                                                    _5142 = (2.0 * _2972) * _2974;
                                                                                }
                                                                                else
                                                                                {
                                                                                    _5142 = fma((1.0 - _2972) * (-2.0), 1.0 - _2974, 1.0);
                                                                                }
                                                                                _5167 = float3(_5140, _5141, _5142) * 1.0;
                                                                                break;
                                                                            }
                                                                            else
                                                                            {
                                                                                if (_4958 == 18)
                                                                                {
                                                                                    _5167 = ((fast::min(_1695, _1692) - fast::max(_1695, _1692)) + float3(1.0)) * 1.0;
                                                                                    break;
                                                                                }
                                                                                else
                                                                                {
                                                                                    if (_4958 == 19)
                                                                                    {
                                                                                        float _3056 = _1682.x;
                                                                                        float _3058 = _1692.x;
                                                                                        float _5137;
                                                                                        if (_3058 < 0.5)
                                                                                        {
                                                                                            _5137 = fast::min(2.0 * _3058, _3056);
                                                                                        }
                                                                                        else
                                                                                        {
                                                                                            _5137 = fast::max(2.0 * (_3058 - 0.5), _3056);
                                                                                        }
                                                                                        float _3061 = _1682.y;
                                                                                        float _3063 = _1692.y;
                                                                                        float _5138;
                                                                                        if (_3063 < 0.5)
                                                                                        {
                                                                                            _5138 = fast::min(2.0 * _3063, _3061);
                                                                                        }
                                                                                        else
                                                                                        {
                                                                                            _5138 = fast::max(2.0 * (_3063 - 0.5), _3061);
                                                                                        }
                                                                                        float _3066 = _1682.z;
                                                                                        float _3068 = _1692.z;
                                                                                        float _5139;
                                                                                        if (_3068 < 0.5)
                                                                                        {
                                                                                            _5139 = fast::min(2.0 * _3068, _3066);
                                                                                        }
                                                                                        else
                                                                                        {
                                                                                            _5139 = fast::max(2.0 * (_3068 - 0.5), _3066);
                                                                                        }
                                                                                        _5167 = float3(_5137, _5138, _5139) * 1.0;
                                                                                        break;
                                                                                    }
                                                                                    else
                                                                                    {
                                                                                        if (_4958 == 20)
                                                                                        {
                                                                                            float _3176 = _1682.x;
                                                                                            float _3178 = _1692.x;
                                                                                            float _5134;
                                                                                            if (_3178 == 1.0)
                                                                                            {
                                                                                                _5134 = _3178;
                                                                                            }
                                                                                            else
                                                                                            {
                                                                                                _5134 = fast::min((_3176 * _3176) / (1.0 - _3178), 1.0);
                                                                                            }
                                                                                            float _3181 = _1682.y;
                                                                                            float _3183 = _1692.y;
                                                                                            float _5135;
                                                                                            if (_3183 == 1.0)
                                                                                            {
                                                                                                _5135 = _3183;
                                                                                            }
                                                                                            else
                                                                                            {
                                                                                                _5135 = fast::min((_3181 * _3181) / (1.0 - _3183), 1.0);
                                                                                            }
                                                                                            float _3186 = _1682.z;
                                                                                            float _3188 = _1692.z;
                                                                                            float _5136;
                                                                                            if (_3188 == 1.0)
                                                                                            {
                                                                                                _5136 = _3188;
                                                                                            }
                                                                                            else
                                                                                            {
                                                                                                _5136 = fast::min((_3186 * _3186) / (1.0 - _3188), 1.0);
                                                                                            }
                                                                                            _5167 = float3(_5134, _5135, _5136) * 1.0;
                                                                                            break;
                                                                                        }
                                                                                        else
                                                                                        {
                                                                                            if (_4958 == 21)
                                                                                            {
                                                                                                _5167 = float3(fma(_1682.x - 1.0, 1.0 - _1692.x, 1.0), fma(_1682.y - 1.0, 1.0 - _1692.y, 1.0), fma(_1682.z - 1.0, 1.0 - _1692.z, 1.0)) * 1.0;
                                                                                                break;
                                                                                            }
                                                                                            else
                                                                                            {
                                                                                                if (_4958 == 22)
                                                                                                {
                                                                                                    float _3299 = _1682.x;
                                                                                                    float _3301 = _1692.x;
                                                                                                    float _5131;
                                                                                                    if (_3301 < 0.5)
                                                                                                    {
                                                                                                        _5131 = fma(2.0 * _3299, _3301, (_3299 * _3299) * fma(-2.0, _3301, 1.0));
                                                                                                    }
                                                                                                    else
                                                                                                    {
                                                                                                        _5131 = fma(sqrt(_3299), fma(2.0, _3301, -1.0), (2.0 * _3299) * (1.0 - _3301));
                                                                                                    }
                                                                                                    float _3304 = _1682.y;
                                                                                                    float _3306 = _1692.y;
                                                                                                    float _5132;
                                                                                                    if (_3306 < 0.5)
                                                                                                    {
                                                                                                        _5132 = fma(2.0 * _3304, _3306, (_3304 * _3304) * fma(-2.0, _3306, 1.0));
                                                                                                    }
                                                                                                    else
                                                                                                    {
                                                                                                        _5132 = fma(sqrt(_3304), fma(2.0, _3306, -1.0), (2.0 * _3304) * (1.0 - _3306));
                                                                                                    }
                                                                                                    float _3309 = _1682.z;
                                                                                                    float _3311 = _1692.z;
                                                                                                    float _5133;
                                                                                                    if (_3311 < 0.5)
                                                                                                    {
                                                                                                        _5133 = fma(2.0 * _3309, _3311, (_3309 * _3309) * fma(-2.0, _3311, 1.0));
                                                                                                    }
                                                                                                    else
                                                                                                    {
                                                                                                        _5133 = fma(sqrt(_3309), fma(2.0, _3311, -1.0), (2.0 * _3309) * (1.0 - _3311));
                                                                                                    }
                                                                                                    _5167 = float3(_5131, _5132, _5133) * 1.0;
                                                                                                    break;
                                                                                                }
                                                                                                else
                                                                                                {
                                                                                                    if (_4958 == 23)
                                                                                                    {
                                                                                                        _5167 = fast::max((_1695 + _1692) - float3(1.0), float3(0.0)) * 1.0;
                                                                                                        break;
                                                                                                    }
                                                                                                    else
                                                                                                    {
                                                                                                        if (_4958 == 24)
                                                                                                        {
                                                                                                            float _3429 = _1682.x;
                                                                                                            float _3431 = _1692.x;
                                                                                                            float _5124;
                                                                                                            if (_3431 < 0.5)
                                                                                                            {
                                                                                                                float _3455 = 2.0 * _3431;
                                                                                                                float _5123;
                                                                                                                if (_3455 == 0.0)
                                                                                                                {
                                                                                                                    _5123 = _3455;
                                                                                                                }
                                                                                                                else
                                                                                                                {
                                                                                                                    _5123 = fast::max(1.0 - ((1.0 - _3429) / _3455), 0.0);
                                                                                                                }
                                                                                                                _5124 = _5123;
                                                                                                            }
                                                                                                            else
                                                                                                            {
                                                                                                                float _3460 = _3431 - 0.5;
                                                                                                                float _3461 = 2.0 * _3460;
                                                                                                                float _5122;
                                                                                                                if (_3461 == 1.0)
                                                                                                                {
                                                                                                                    _5122 = _3461;
                                                                                                                }
                                                                                                                else
                                                                                                                {
                                                                                                                    _5122 = fast::min(_3429 / fma(-2.0, _3460, 1.0), 1.0);
                                                                                                                }
                                                                                                                _5124 = _5122;
                                                                                                            }
                                                                                                            float _3434 = _1682.y;
                                                                                                            float _3436 = _1692.y;
                                                                                                            float _5127;
                                                                                                            if (_3436 < 0.5)
                                                                                                            {
                                                                                                                float _3508 = 2.0 * _3436;
                                                                                                                float _5126;
                                                                                                                if (_3508 == 0.0)
                                                                                                                {
                                                                                                                    _5126 = _3508;
                                                                                                                }
                                                                                                                else
                                                                                                                {
                                                                                                                    _5126 = fast::max(1.0 - ((1.0 - _3434) / _3508), 0.0);
                                                                                                                }
                                                                                                                _5127 = _5126;
                                                                                                            }
                                                                                                            else
                                                                                                            {
                                                                                                                float _3513 = _3436 - 0.5;
                                                                                                                float _3514 = 2.0 * _3513;
                                                                                                                float _5125;
                                                                                                                if (_3514 == 1.0)
                                                                                                                {
                                                                                                                    _5125 = _3514;
                                                                                                                }
                                                                                                                else
                                                                                                                {
                                                                                                                    _5125 = fast::min(_3434 / fma(-2.0, _3513, 1.0), 1.0);
                                                                                                                }
                                                                                                                _5127 = _5125;
                                                                                                            }
                                                                                                            float _3439 = _1682.z;
                                                                                                            float _3441 = _1692.z;
                                                                                                            float _5130;
                                                                                                            if (_3441 < 0.5)
                                                                                                            {
                                                                                                                float _3561 = 2.0 * _3441;
                                                                                                                float _5129;
                                                                                                                if (_3561 == 0.0)
                                                                                                                {
                                                                                                                    _5129 = _3561;
                                                                                                                }
                                                                                                                else
                                                                                                                {
                                                                                                                    _5129 = fast::max(1.0 - ((1.0 - _3439) / _3561), 0.0);
                                                                                                                }
                                                                                                                _5130 = _5129;
                                                                                                            }
                                                                                                            else
                                                                                                            {
                                                                                                                float _3566 = _3441 - 0.5;
                                                                                                                float _3567 = 2.0 * _3566;
                                                                                                                float _5128;
                                                                                                                if (_3567 == 1.0)
                                                                                                                {
                                                                                                                    _5128 = _3567;
                                                                                                                }
                                                                                                                else
                                                                                                                {
                                                                                                                    _5128 = fast::min(_3439 / fma(-2.0, _3566, 1.0), 1.0);
                                                                                                                }
                                                                                                                _5130 = _5128;
                                                                                                            }
                                                                                                            _5167 = float3(_5124, _5127, _5130) * 1.0;
                                                                                                            break;
                                                                                                        }
                                                                                                        else
                                                                                                        {
                                                                                                            if (_4958 == 25)
                                                                                                            {
                                                                                                                float _3632 = _1692.x;
                                                                                                                float _3634 = _1692.y;
                                                                                                                float _3637 = _1692.z;
                                                                                                                float _3638 = fast::min(fast::min(_3632, _3634), _3637);
                                                                                                                float _3646 = fast::max(fast::max(_3632, _3634), _3637);
                                                                                                                float _3649 = _3646 - _3638;
                                                                                                                float _3652 = _3646 + _3638;
                                                                                                                float _3653 = _3652 * 0.5;
                                                                                                                float3 _4772 = _4960;
                                                                                                                _4772.z = _3653;
                                                                                                                bool _3656 = _3649 == 0.0;
                                                                                                                float3 _5046;
                                                                                                                if (_3656)
                                                                                                                {
                                                                                                                    _5046 = float3(0.0, 0.0, _3653);
                                                                                                                }
                                                                                                                else
                                                                                                                {
                                                                                                                    float3 _5042;
                                                                                                                    if (_3653 < 0.5)
                                                                                                                    {
                                                                                                                        float3 _4779 = _4772;
                                                                                                                        _4779.y = _3649 / _3652;
                                                                                                                        _5042 = _4779;
                                                                                                                    }
                                                                                                                    else
                                                                                                                    {
                                                                                                                        float3 _4781 = _4772;
                                                                                                                        _4781.y = _3649 / ((2.0 - _3646) - _3638);
                                                                                                                        _5042 = _4781;
                                                                                                                    }
                                                                                                                    float _3686 = _3649 * 0.5;
                                                                                                                    float _3689 = fma(_3646 - _3632, 0.16666667163372039794921875, _3686) / _3649;
                                                                                                                    float _3699 = fma(_3646 - _3634, 0.16666667163372039794921875, _3686) / _3649;
                                                                                                                    float _3709 = fma(_3646 - _3637, 0.16666667163372039794921875, _3686) / _3649;
                                                                                                                    float3 _5043;
                                                                                                                    if (_3632 == _3646)
                                                                                                                    {
                                                                                                                        float3 _4787 = _5042;
                                                                                                                        _4787.x = _3709 - _3699;
                                                                                                                        _5043 = _4787;
                                                                                                                    }
                                                                                                                    else
                                                                                                                    {
                                                                                                                        float3 _5044;
                                                                                                                        if (_3634 == _3646)
                                                                                                                        {
                                                                                                                            float3 _4790 = _5042;
                                                                                                                            _4790.x = (0.3333333432674407958984375 + _3689) - _3709;
                                                                                                                            _5044 = _4790;
                                                                                                                        }
                                                                                                                        else
                                                                                                                        {
                                                                                                                            float3 _5045;
                                                                                                                            if (_3637 == _3646)
                                                                                                                            {
                                                                                                                                float3 _4793 = _5042;
                                                                                                                                _4793.x = (0.666666686534881591796875 + _3699) - _3689;
                                                                                                                                _5045 = _4793;
                                                                                                                            }
                                                                                                                            else
                                                                                                                            {
                                                                                                                                _5045 = _5042;
                                                                                                                            }
                                                                                                                            _5044 = _5045;
                                                                                                                        }
                                                                                                                        _5043 = _5044;
                                                                                                                    }
                                                                                                                    float3 _5047;
                                                                                                                    if (_5043.x < 0.0)
                                                                                                                    {
                                                                                                                        float3 _4797 = _5043;
                                                                                                                        _4797.x = _5043.x + 1.0;
                                                                                                                        _5047 = _4797;
                                                                                                                    }
                                                                                                                    else
                                                                                                                    {
                                                                                                                        float3 _5048;
                                                                                                                        if (_5043.x > 1.0)
                                                                                                                        {
                                                                                                                            float3 _4801 = _5043;
                                                                                                                            _4801.x = _5043.x - 1.0;
                                                                                                                            _5048 = _4801;
                                                                                                                        }
                                                                                                                        else
                                                                                                                        {
                                                                                                                            _5048 = _5043;
                                                                                                                        }
                                                                                                                        _5047 = _5048;
                                                                                                                    }
                                                                                                                    _5046 = _5047;
                                                                                                                }
                                                                                                                float3 _5061;
                                                                                                                if (_3656)
                                                                                                                {
                                                                                                                    _5061 = float3(0.0, 0.0, _3653);
                                                                                                                }
                                                                                                                else
                                                                                                                {
                                                                                                                    _5061 = _4772;
                                                                                                                }
                                                                                                                float3 _5121;
                                                                                                                if (_5046.y == 0.0)
                                                                                                                {
                                                                                                                    _5121 = float3(_5061.z);
                                                                                                                }
                                                                                                                else
                                                                                                                {
                                                                                                                    float _5064;
                                                                                                                    if (_5061.z < 0.5)
                                                                                                                    {
                                                                                                                        _5064 = _5061.z * (1.0 + _5046.y);
                                                                                                                    }
                                                                                                                    else
                                                                                                                    {
                                                                                                                        _5064 = fma(-_5046.y, _5061.z, _5061.z + _5046.y);
                                                                                                                    }
                                                                                                                    float _3957 = fma(2.0, _5061.z, -_5064);
                                                                                                                    float _3960 = _5046.x + 0.3333333432674407958984375;
                                                                                                                    float _5065;
                                                                                                                    if (_3960 < 0.0)
                                                                                                                    {
                                                                                                                        _5065 = _5046.x + 1.33333337306976318359375;
                                                                                                                    }
                                                                                                                    else
                                                                                                                    {
                                                                                                                        float _5066;
                                                                                                                        if (_3960 > 1.0)
                                                                                                                        {
                                                                                                                            _5066 = _5046.x + (-0.66666662693023681640625);
                                                                                                                        }
                                                                                                                        else
                                                                                                                        {
                                                                                                                            _5066 = _3960;
                                                                                                                        }
                                                                                                                        _5065 = _5066;
                                                                                                                    }
                                                                                                                    float _5067;
                                                                                                                    if ((6.0 * _5065) < 1.0)
                                                                                                                    {
                                                                                                                        _5067 = fma((_5064 - _3957) * 6.0, _5065, _3957);
                                                                                                                    }
                                                                                                                    else
                                                                                                                    {
                                                                                                                        float _5068;
                                                                                                                        if ((2.0 * _5065) < 1.0)
                                                                                                                        {
                                                                                                                            _5068 = _5064;
                                                                                                                        }
                                                                                                                        else
                                                                                                                        {
                                                                                                                            float _5069;
                                                                                                                            if ((3.0 * _5065) < 2.0)
                                                                                                                            {
                                                                                                                                _5069 = fma((_5064 - _3957) * (0.666666686534881591796875 - _5065), 6.0, _3957);
                                                                                                                            }
                                                                                                                            else
                                                                                                                            {
                                                                                                                                _5069 = _3957;
                                                                                                                            }
                                                                                                                            _5068 = _5069;
                                                                                                                        }
                                                                                                                        _5067 = _5068;
                                                                                                                    }
                                                                                                                    float _5096;
                                                                                                                    if (_5046.x < 0.0)
                                                                                                                    {
                                                                                                                        _5096 = _5046.x + 1.0;
                                                                                                                    }
                                                                                                                    else
                                                                                                                    {
                                                                                                                        float _5097;
                                                                                                                        if (_5046.x > 1.0)
                                                                                                                        {
                                                                                                                            _5097 = _5046.x - 1.0;
                                                                                                                        }
                                                                                                                        else
                                                                                                                        {
                                                                                                                            _5097 = _5046.x;
                                                                                                                        }
                                                                                                                        _5096 = _5097;
                                                                                                                    }
                                                                                                                    float _5098;
                                                                                                                    if ((6.0 * _5096) < 1.0)
                                                                                                                    {
                                                                                                                        _5098 = fma((_5064 - _3957) * 6.0, _5096, _3957);
                                                                                                                    }
                                                                                                                    else
                                                                                                                    {
                                                                                                                        float _5099;
                                                                                                                        if ((2.0 * _5096) < 1.0)
                                                                                                                        {
                                                                                                                            _5099 = _5064;
                                                                                                                        }
                                                                                                                        else
                                                                                                                        {
                                                                                                                            float _5100;
                                                                                                                            if ((3.0 * _5096) < 2.0)
                                                                                                                            {
                                                                                                                                _5100 = fma((_5064 - _3957) * (0.666666686534881591796875 - _5096), 6.0, _3957);
                                                                                                                            }
                                                                                                                            else
                                                                                                                            {
                                                                                                                                _5100 = _3957;
                                                                                                                            }
                                                                                                                            _5099 = _5100;
                                                                                                                        }
                                                                                                                        _5098 = _5099;
                                                                                                                    }
                                                                                                                    float _3973 = _5046.x - 0.3333333432674407958984375;
                                                                                                                    float _5111;
                                                                                                                    if (_3973 < 0.0)
                                                                                                                    {
                                                                                                                        _5111 = _5046.x + 0.66666662693023681640625;
                                                                                                                    }
                                                                                                                    else
                                                                                                                    {
                                                                                                                        float _5112;
                                                                                                                        if (_3973 > 1.0)
                                                                                                                        {
                                                                                                                            _5112 = _5046.x - 1.33333337306976318359375;
                                                                                                                        }
                                                                                                                        else
                                                                                                                        {
                                                                                                                            _5112 = _3973;
                                                                                                                        }
                                                                                                                        _5111 = _5112;
                                                                                                                    }
                                                                                                                    float _5113;
                                                                                                                    if ((6.0 * _5111) < 1.0)
                                                                                                                    {
                                                                                                                        _5113 = fma((_5064 - _3957) * 6.0, _5111, _3957);
                                                                                                                    }
                                                                                                                    else
                                                                                                                    {
                                                                                                                        float _5114;
                                                                                                                        if ((2.0 * _5111) < 1.0)
                                                                                                                        {
                                                                                                                            _5114 = _5064;
                                                                                                                        }
                                                                                                                        else
                                                                                                                        {
                                                                                                                            float _5115;
                                                                                                                            if ((3.0 * _5111) < 2.0)
                                                                                                                            {
                                                                                                                                _5115 = fma((_5064 - _3957) * (0.666666686534881591796875 - _5111), 6.0, _3957);
                                                                                                                            }
                                                                                                                            else
                                                                                                                            {
                                                                                                                                _5115 = _3957;
                                                                                                                            }
                                                                                                                            _5114 = _5115;
                                                                                                                        }
                                                                                                                        _5113 = _5114;
                                                                                                                    }
                                                                                                                    _5121 = float3(_5067, _5098, _5113);
                                                                                                                }
                                                                                                                _5167 = _5121;
                                                                                                                break;
                                                                                                            }
                                                                                                            else
                                                                                                            {
                                                                                                                if (_4958 == 26)
                                                                                                                {
                                                                                                                    float _4169 = _1692.x;
                                                                                                                    float _4171 = _1692.y;
                                                                                                                    float _4174 = _1692.z;
                                                                                                                    float _4175 = fast::min(fast::min(_4169, _4171), _4174);
                                                                                                                    float _4183 = fast::max(fast::max(_4169, _4171), _4174);
                                                                                                                    float _4186 = _4183 - _4175;
                                                                                                                    float _4189 = _4183 + _4175;
                                                                                                                    float _4190 = _4189 * 0.5;
                                                                                                                    float3 _4868 = _4960;
                                                                                                                    _4868.z = _4190;
                                                                                                                    bool _4193 = _4186 == 0.0;
                                                                                                                    float3 _4965;
                                                                                                                    if (_4193)
                                                                                                                    {
                                                                                                                        _4965 = float3(0.0, 0.0, _4190);
                                                                                                                    }
                                                                                                                    else
                                                                                                                    {
                                                                                                                        float3 _4961;
                                                                                                                        if (_4190 < 0.5)
                                                                                                                        {
                                                                                                                            float3 _4875 = _4868;
                                                                                                                            _4875.y = _4186 / _4189;
                                                                                                                            _4961 = _4875;
                                                                                                                        }
                                                                                                                        else
                                                                                                                        {
                                                                                                                            float3 _4877 = _4868;
                                                                                                                            _4877.y = _4186 / ((2.0 - _4183) - _4175);
                                                                                                                            _4961 = _4877;
                                                                                                                        }
                                                                                                                        _4965 = _4961;
                                                                                                                    }
                                                                                                                    float3 _4980;
                                                                                                                    if (_4193)
                                                                                                                    {
                                                                                                                        _4980 = float3(0.0, 0.0, _4190);
                                                                                                                    }
                                                                                                                    else
                                                                                                                    {
                                                                                                                        float _4366 = _4186 * 0.5;
                                                                                                                        float _4369 = fma(_4183 - _4169, 0.16666667163372039794921875, _4366) / _4186;
                                                                                                                        float _4379 = fma(_4183 - _4171, 0.16666667163372039794921875, _4366) / _4186;
                                                                                                                        float _4389 = fma(_4183 - _4174, 0.16666667163372039794921875, _4366) / _4186;
                                                                                                                        float3 _4977;
                                                                                                                        if (_4169 == _4183)
                                                                                                                        {
                                                                                                                            float3 _4920 = _5211;
                                                                                                                            _4920.x = _4389 - _4379;
                                                                                                                            _4977 = _4920;
                                                                                                                        }
                                                                                                                        else
                                                                                                                        {
                                                                                                                            float3 _4978;
                                                                                                                            if (_4171 == _4183)
                                                                                                                            {
                                                                                                                                float3 _4923 = _5211;
                                                                                                                                _4923.x = (0.3333333432674407958984375 + _4369) - _4389;
                                                                                                                                _4978 = _4923;
                                                                                                                            }
                                                                                                                            else
                                                                                                                            {
                                                                                                                                float3 _4979;
                                                                                                                                if (_4174 == _4183)
                                                                                                                                {
                                                                                                                                    float3 _4926 = _5211;
                                                                                                                                    _4926.x = (0.666666686534881591796875 + _4379) - _4369;
                                                                                                                                    _4979 = _4926;
                                                                                                                                }
                                                                                                                                else
                                                                                                                                {
                                                                                                                                    _4979 = _4868;
                                                                                                                                }
                                                                                                                                _4978 = _4979;
                                                                                                                            }
                                                                                                                            _4977 = _4978;
                                                                                                                        }
                                                                                                                        float3 _4981;
                                                                                                                        if (_4977.x < 0.0)
                                                                                                                        {
                                                                                                                            float3 _4930 = _5211;
                                                                                                                            _4930.x = _4977.x + 1.0;
                                                                                                                            _4981 = _4930;
                                                                                                                        }
                                                                                                                        else
                                                                                                                        {
                                                                                                                            float3 _4982;
                                                                                                                            if (_4977.x > 1.0)
                                                                                                                            {
                                                                                                                                float3 _4934 = _5211;
                                                                                                                                _4934.x = _4977.x - 1.0;
                                                                                                                                _4982 = _4934;
                                                                                                                            }
                                                                                                                            else
                                                                                                                            {
                                                                                                                                _4982 = _4977;
                                                                                                                            }
                                                                                                                            _4981 = _4982;
                                                                                                                        }
                                                                                                                        _4980 = _4981;
                                                                                                                    }
                                                                                                                    float3 _5040;
                                                                                                                    if (_4965.y == 0.0)
                                                                                                                    {
                                                                                                                        _5040 = float3(_4965.z);
                                                                                                                    }
                                                                                                                    else
                                                                                                                    {
                                                                                                                        float _4983;
                                                                                                                        if (_4965.z < 0.5)
                                                                                                                        {
                                                                                                                            _4983 = _4965.z * (1.0 + _4965.y);
                                                                                                                        }
                                                                                                                        else
                                                                                                                        {
                                                                                                                            _4983 = fma(-_4965.y, _4965.z, _4965.z + _4965.y);
                                                                                                                        }
                                                                                                                        float _4494 = fma(2.0, _4965.z, -_4983);
                                                                                                                        float _4497 = _4980.x + 0.3333333432674407958984375;
                                                                                                                        float _4984;
                                                                                                                        if (_4497 < 0.0)
                                                                                                                        {
                                                                                                                            _4984 = _4980.x + 1.33333337306976318359375;
                                                                                                                        }
                                                                                                                        else
                                                                                                                        {
                                                                                                                            float _4985;
                                                                                                                            if (_4497 > 1.0)
                                                                                                                            {
                                                                                                                                _4985 = _4980.x + (-0.66666662693023681640625);
                                                                                                                            }
                                                                                                                            else
                                                                                                                            {
                                                                                                                                _4985 = _4497;
                                                                                                                            }
                                                                                                                            _4984 = _4985;
                                                                                                                        }
                                                                                                                        float _4986;
                                                                                                                        if ((6.0 * _4984) < 1.0)
                                                                                                                        {
                                                                                                                            _4986 = fma((_4983 - _4494) * 6.0, _4984, _4494);
                                                                                                                        }
                                                                                                                        else
                                                                                                                        {
                                                                                                                            float _4987;
                                                                                                                            if ((2.0 * _4984) < 1.0)
                                                                                                                            {
                                                                                                                                _4987 = _4983;
                                                                                                                            }
                                                                                                                            else
                                                                                                                            {
                                                                                                                                float _4988;
                                                                                                                                if ((3.0 * _4984) < 2.0)
                                                                                                                                {
                                                                                                                                    _4988 = fma((_4983 - _4494) * (0.666666686534881591796875 - _4984), 6.0, _4494);
                                                                                                                                }
                                                                                                                                else
                                                                                                                                {
                                                                                                                                    _4988 = _4494;
                                                                                                                                }
                                                                                                                                _4987 = _4988;
                                                                                                                            }
                                                                                                                            _4986 = _4987;
                                                                                                                        }
                                                                                                                        float _5015;
                                                                                                                        if (_4980.x < 0.0)
                                                                                                                        {
                                                                                                                            _5015 = _4980.x + 1.0;
                                                                                                                        }
                                                                                                                        else
                                                                                                                        {
                                                                                                                            float _5016;
                                                                                                                            if (_4980.x > 1.0)
                                                                                                                            {
                                                                                                                                _5016 = _4980.x - 1.0;
                                                                                                                            }
                                                                                                                            else
                                                                                                                            {
                                                                                                                                _5016 = _4980.x;
                                                                                                                            }
                                                                                                                            _5015 = _5016;
                                                                                                                        }
                                                                                                                        float _5017;
                                                                                                                        if ((6.0 * _5015) < 1.0)
                                                                                                                        {
                                                                                                                            _5017 = fma((_4983 - _4494) * 6.0, _5015, _4494);
                                                                                                                        }
                                                                                                                        else
                                                                                                                        {
                                                                                                                            float _5018;
                                                                                                                            if ((2.0 * _5015) < 1.0)
                                                                                                                            {
                                                                                                                                _5018 = _4983;
                                                                                                                            }
                                                                                                                            else
                                                                                                                            {
                                                                                                                                float _5019;
                                                                                                                                if ((3.0 * _5015) < 2.0)
                                                                                                                                {
                                                                                                                                    _5019 = fma((_4983 - _4494) * (0.666666686534881591796875 - _5015), 6.0, _4494);
                                                                                                                                }
                                                                                                                                else
                                                                                                                                {
                                                                                                                                    _5019 = _4494;
                                                                                                                                }
                                                                                                                                _5018 = _5019;
                                                                                                                            }
                                                                                                                            _5017 = _5018;
                                                                                                                        }
                                                                                                                        float _4510 = _4980.x - 0.3333333432674407958984375;
                                                                                                                        float _5030;
                                                                                                                        if (_4510 < 0.0)
                                                                                                                        {
                                                                                                                            _5030 = _4980.x + 0.66666662693023681640625;
                                                                                                                        }
                                                                                                                        else
                                                                                                                        {
                                                                                                                            float _5031;
                                                                                                                            if (_4510 > 1.0)
                                                                                                                            {
                                                                                                                                _5031 = _4980.x - 1.33333337306976318359375;
                                                                                                                            }
                                                                                                                            else
                                                                                                                            {
                                                                                                                                _5031 = _4510;
                                                                                                                            }
                                                                                                                            _5030 = _5031;
                                                                                                                        }
                                                                                                                        float _5032;
                                                                                                                        if ((6.0 * _5030) < 1.0)
                                                                                                                        {
                                                                                                                            _5032 = fma((_4983 - _4494) * 6.0, _5030, _4494);
                                                                                                                        }
                                                                                                                        else
                                                                                                                        {
                                                                                                                            float _5033;
                                                                                                                            if ((2.0 * _5030) < 1.0)
                                                                                                                            {
                                                                                                                                _5033 = _4983;
                                                                                                                            }
                                                                                                                            else
                                                                                                                            {
                                                                                                                                float _5034;
                                                                                                                                if ((3.0 * _5030) < 2.0)
                                                                                                                                {
                                                                                                                                    _5034 = fma((_4983 - _4494) * (0.666666686534881591796875 - _5030), 6.0, _4494);
                                                                                                                                }
                                                                                                                                else
                                                                                                                                {
                                                                                                                                    _5034 = _4494;
                                                                                                                                }
                                                                                                                                _5033 = _5034;
                                                                                                                            }
                                                                                                                            _5032 = _5033;
                                                                                                                        }
                                                                                                                        _5040 = float3(_4986, _5017, _5032);
                                                                                                                    }
                                                                                                                    _5167 = _5040;
                                                                                                                    break;
                                                                                                                }
                                                                                                                else
                                                                                                                {
                                                                                                                    _5167 = _1695;
                                                                                                                    break;
                                                                                                                }
                                                                                                            }
                                                                                                        }
                                                                                                    }
                                                                                                }
                                                                                            }
                                                                                        }
                                                                                    }
                                                                                }
                                                                            }
                                                                        }
                                                                    }
                                                                }
                                                            }
                                                        }
                                                    }
                                                }
                                            }
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            }
        } while(false);
        out.gl_FragColor = float4((_1695 * (1.0 - _1687)) + (_5167 * _1687), 1.0);
        break;
    } while(false);
    return out;
}

