#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

struct buffer_t
{
    float alphaFactor;
    int blendMode;
    float progress;
    int baseTexWidth;
    int baseTexHeight;
    float2 fullBlendTexSize;
    int clockwise;
};

constant float3 _9029 = {};
constant float3 _10064 = {};

struct main0_out
{
    float4 gl_FragColor [[color(0)]];
};

struct main0_in
{
    float2 texCoord [[user(locn0)]];
};

fragment main0_out main0(main0_in in [[stage_in]], constant buffer_t& buffer, texture2d<float> inputImageTexture [[texture(0)]], texture2d<float> inputImageTexture2 [[texture(1)]], texture2d<float> blendTexture [[texture(2)]], sampler inputImageTextureSmplr [[sampler(0)]], sampler inputImageTexture2Smplr [[sampler(1)]], sampler blendTextureSmplr [[sampler(2)]])
{
    main0_out out = {};
    float4 _1904 = inputImageTexture.sample(inputImageTextureSmplr, float2(in.texCoord.x, 1.f - in.texCoord.y));
    float4 _1909 = inputImageTexture2.sample(inputImageTexture2Smplr, float2(in.texCoord.x, 1.f - in.texCoord.y));
    float4 _9968;
    if ((buffer.progress >= 0.0) && (buffer.progress < 1.0))
    {
        float _1930 = float(buffer.baseTexWidth);
        float _1933 = float(buffer.baseTexHeight);
        float2 _1934 = float2(_1930, _1933);
        float _1940 = _1933 / _1930;
        float2 _1951 = _1934 * 0.5;
        float _9016;
        if ((buffer.fullBlendTexSize.y / buffer.fullBlendTexSize.x) > _1940)
        {
            _9016 = _1930 / buffer.fullBlendTexSize.x;
        }
        else
        {
            _9016 = _1933 / buffer.fullBlendTexSize.y;
        }
        float _9015;
        float _9019;
        if (_1940 > 1.0)
        {
            float _9018;
            if ((buffer.fullBlendTexSize.x / buffer.fullBlendTexSize.y) > _1940)
            {
                _9018 = _1930 / buffer.fullBlendTexSize.y;
            }
            else
            {
                _9018 = _1933 / buffer.fullBlendTexSize.x;
            }
            _9019 = (buffer.clockwise == 1) ? 1.57079637050628662109375 : (-1.57079637050628662109375);
            _9015 = _9018;
        }
        else
        {
            _9019 = 0.0;
            _9015 = _9016;
        }
        float4 _9969;
        if (buffer.progress < 0.5)
        {
            float4 _9967;
            do
            {
                float2 _2108 = in.texCoord * _1934;
                float _2219 = cos(_9019);
                float _2221 = sin(_9019);
                float _2235 = _1951.x;
                float _2240 = _1951.y;
                float3 _2243 = float3x3(float3(_2219, -_2221, 0.0), float3(_2221, _2219, 0.0), float3(0.0, 0.0, 1.0)) * float3(_2108.x - _2235, _2108.y - _2240, 1.0);
                float2 _2271 = ((float2(_2243.x + _2235, _2243.y + _2240) - _1951) / (buffer.fullBlendTexSize * _9015)) + float2(0.5);
                float _2122 = _2271.x;
                bool _2123 = _2122 >= 0.0;
                bool _2129;
                if (_2123)
                {
                    _2129 = _2122 <= 1.0;
                }
                else
                {
                    _2129 = _2123;
                }
                bool _2135;
                if (_2129)
                {
                    _2135 = _2271.y >= 0.0;
                }
                else
                {
                    _2135 = _2129;
                }
                bool _2141;
                if (_2135)
                {
                    _2141 = _2271.y <= 1.0;
                }
                else
                {
                    _2141 = _2135;
                }
                if (!_2141)
                {
                    _9967 = _1904;
                    break;
                }
                float4 _2145 = blendTexture.sample(blendTextureSmplr, _2271);
                float4 _2151 = _2145 * buffer.alphaFactor;
                if (buffer.blendMode < 0)
                {
                    _9967 = _2151;
                    break;
                }
                int _9496;
                if (buffer.blendMode >= 1000)
                {
                    if (_2151.w == 0.0)
                    {
                        _9967 = _2151;
                        break;
                    }
                    _9496 = buffer.blendMode - 1000;
                }
                else
                {
                    _9496 = buffer.blendMode;
                }
                float _2175 = _2151.w;
                float3 _2180 = fast::clamp(_2151.xyz * (1.0 / _2175), float3(0.0), float3(1.0));
                float3 _2182 = _1904.xyz;
                float3 _9746;
                do
                {
                    if (_9496 == 0)
                    {
                        _9746 = _2180 * 1.0;
                        break;
                    }
                    else
                    {
                        if (_9496 == 1)
                        {
                            _9746 = fast::min(_2182 + _2180, float3(1.0)) * 1.0;
                            break;
                        }
                        else
                        {
                            if (_9496 == 2)
                            {
                                _9746 = ((_2182 + _2180) * float3(0.5)) * 1.0;
                                break;
                            }
                            else
                            {
                                if (_9496 == 3)
                                {
                                    float _2753 = _2180.x;
                                    float _9743;
                                    if (_2753 == 0.0)
                                    {
                                        _9743 = _2753;
                                    }
                                    else
                                    {
                                        _9743 = fast::max(1.0 - ((1.0 - _1904.x) / _2753), 0.0);
                                    }
                                    float _2758 = _2180.y;
                                    float _9744;
                                    if (_2758 == 0.0)
                                    {
                                        _9744 = _2758;
                                    }
                                    else
                                    {
                                        _9744 = fast::max(1.0 - ((1.0 - _1904.y) / _2758), 0.0);
                                    }
                                    float _2763 = _2180.z;
                                    float _9745;
                                    if (_2763 == 0.0)
                                    {
                                        _9745 = _2763;
                                    }
                                    else
                                    {
                                        _9745 = fast::max(1.0 - ((1.0 - _1904.z) / _2763), 0.0);
                                    }
                                    _9746 = float3(_9743, _9744, _9745) * 1.0;
                                    break;
                                }
                                else
                                {
                                    if (_9496 == 4)
                                    {
                                        float _2825 = _2180.x;
                                        float _9740;
                                        if (_2825 == 1.0)
                                        {
                                            _9740 = _2825;
                                        }
                                        else
                                        {
                                            _9740 = fast::min(_1904.x / (1.0 - _2825), 1.0);
                                        }
                                        float _2830 = _2180.y;
                                        float _9741;
                                        if (_2830 == 1.0)
                                        {
                                            _9741 = _2830;
                                        }
                                        else
                                        {
                                            _9741 = fast::min(_1904.y / (1.0 - _2830), 1.0);
                                        }
                                        float _2835 = _2180.z;
                                        float _9742;
                                        if (_2835 == 1.0)
                                        {
                                            _9742 = _2835;
                                        }
                                        else
                                        {
                                            _9742 = fast::min(_1904.z / (1.0 - _2835), 1.0);
                                        }
                                        _9746 = float3(_9740, _9741, _9742) * 1.0;
                                        break;
                                    }
                                    else
                                    {
                                        if (_9496 == 5)
                                        {
                                            _9746 = float3(fast::min(_2180.x, _1904.x), fast::min(_2180.y, _1904.y), fast::min(_2180.z, _1904.z)) * 1.0;
                                            break;
                                        }
                                        else
                                        {
                                            if (_9496 == 6)
                                            {
                                                _9746 = abs(_2182 - _2180) * 1.0;
                                                break;
                                            }
                                            else
                                            {
                                                if (_9496 == 7)
                                                {
                                                    _9746 = fma(-(_2182 * 2.0), _2180, _2182 + _2180) * 1.0;
                                                    break;
                                                }
                                                else
                                                {
                                                    if (_9496 == 8)
                                                    {
                                                        float _2954 = _2180.x;
                                                        float _2956 = _1904.x;
                                                        float _9737;
                                                        if (_2956 == 1.0)
                                                        {
                                                            _9737 = _2956;
                                                        }
                                                        else
                                                        {
                                                            _9737 = fast::min((_2954 * _2954) / (1.0 - _2956), 1.0);
                                                        }
                                                        float _2959 = _2180.y;
                                                        float _2961 = _1904.y;
                                                        float _9738;
                                                        if (_2961 == 1.0)
                                                        {
                                                            _9738 = _2961;
                                                        }
                                                        else
                                                        {
                                                            _9738 = fast::min((_2959 * _2959) / (1.0 - _2961), 1.0);
                                                        }
                                                        float _2964 = _2180.z;
                                                        float _2966 = _1904.z;
                                                        float _9739;
                                                        if (_2966 == 1.0)
                                                        {
                                                            _9739 = _2966;
                                                        }
                                                        else
                                                        {
                                                            _9739 = fast::min((_2964 * _2964) / (1.0 - _2966), 1.0);
                                                        }
                                                        _9746 = float3(_9737, _9738, _9739) * 1.0;
                                                        break;
                                                    }
                                                    else
                                                    {
                                                        if (_9496 == 9)
                                                        {
                                                            float _3029 = _1904.x;
                                                            float _3031 = _2180.x;
                                                            float _9734;
                                                            if (_3029 < 0.5)
                                                            {
                                                                _9734 = (2.0 * _3029) * _3031;
                                                            }
                                                            else
                                                            {
                                                                _9734 = fma((1.0 - _3029) * (-2.0), 1.0 - _3031, 1.0);
                                                            }
                                                            float _3034 = _1904.y;
                                                            float _3036 = _2180.y;
                                                            float _9735;
                                                            if (_3034 < 0.5)
                                                            {
                                                                _9735 = (2.0 * _3034) * _3036;
                                                            }
                                                            else
                                                            {
                                                                _9735 = fma((1.0 - _3034) * (-2.0), 1.0 - _3036, 1.0);
                                                            }
                                                            float _3039 = _1904.z;
                                                            float _3041 = _2180.z;
                                                            float _9736;
                                                            if (_3039 < 0.5)
                                                            {
                                                                _9736 = (2.0 * _3039) * _3041;
                                                            }
                                                            else
                                                            {
                                                                _9736 = fma((1.0 - _3039) * (-2.0), 1.0 - _3041, 1.0);
                                                            }
                                                            _9746 = float3(_9734, _9735, _9736) * 1.0;
                                                            break;
                                                        }
                                                        else
                                                        {
                                                            if (_9496 == 10)
                                                            {
                                                                float _3113 = _1904.x;
                                                                float _3115 = _2180.x;
                                                                float _9727;
                                                                do
                                                                {
                                                                    if (_3115 < 0.5)
                                                                    {
                                                                        float _3143 = 2.0 * _3115;
                                                                        float _9726;
                                                                        if (_3143 == 0.0)
                                                                        {
                                                                            _9726 = _3143;
                                                                        }
                                                                        else
                                                                        {
                                                                            _9726 = fast::max(1.0 - ((1.0 - _3113) / _3143), 0.0);
                                                                        }
                                                                        _9727 = (_9726 < 0.5) ? 0.0 : 1.0;
                                                                        break;
                                                                    }
                                                                    else
                                                                    {
                                                                        float _3151 = _3115 - 0.5;
                                                                        float _3152 = 2.0 * _3151;
                                                                        float _9725;
                                                                        if (_3152 == 1.0)
                                                                        {
                                                                            _9725 = _3152;
                                                                        }
                                                                        else
                                                                        {
                                                                            _9725 = fast::min(_3113 / fma(-2.0, _3151, 1.0), 1.0);
                                                                        }
                                                                        _9727 = (_9725 < 0.5) ? 0.0 : 1.0;
                                                                        break;
                                                                    }
                                                                } while(false);
                                                                float _3118 = _1904.y;
                                                                float _3120 = _2180.y;
                                                                float _9730;
                                                                do
                                                                {
                                                                    if (_3120 < 0.5)
                                                                    {
                                                                        float _3207 = 2.0 * _3120;
                                                                        float _9729;
                                                                        if (_3207 == 0.0)
                                                                        {
                                                                            _9729 = _3207;
                                                                        }
                                                                        else
                                                                        {
                                                                            _9729 = fast::max(1.0 - ((1.0 - _3118) / _3207), 0.0);
                                                                        }
                                                                        _9730 = (_9729 < 0.5) ? 0.0 : 1.0;
                                                                        break;
                                                                    }
                                                                    else
                                                                    {
                                                                        float _3215 = _3120 - 0.5;
                                                                        float _3216 = 2.0 * _3215;
                                                                        float _9728;
                                                                        if (_3216 == 1.0)
                                                                        {
                                                                            _9728 = _3216;
                                                                        }
                                                                        else
                                                                        {
                                                                            _9728 = fast::min(_3118 / fma(-2.0, _3215, 1.0), 1.0);
                                                                        }
                                                                        _9730 = (_9728 < 0.5) ? 0.0 : 1.0;
                                                                        break;
                                                                    }
                                                                } while(false);
                                                                float _3123 = _1904.z;
                                                                float _3125 = _2180.z;
                                                                float _9733;
                                                                do
                                                                {
                                                                    if (_3125 < 0.5)
                                                                    {
                                                                        float _3271 = 2.0 * _3125;
                                                                        float _9732;
                                                                        if (_3271 == 0.0)
                                                                        {
                                                                            _9732 = _3271;
                                                                        }
                                                                        else
                                                                        {
                                                                            _9732 = fast::max(1.0 - ((1.0 - _3123) / _3271), 0.0);
                                                                        }
                                                                        _9733 = (_9732 < 0.5) ? 0.0 : 1.0;
                                                                        break;
                                                                    }
                                                                    else
                                                                    {
                                                                        float _3279 = _3125 - 0.5;
                                                                        float _3280 = 2.0 * _3279;
                                                                        float _9731;
                                                                        if (_3280 == 1.0)
                                                                        {
                                                                            _9731 = _3280;
                                                                        }
                                                                        else
                                                                        {
                                                                            _9731 = fast::min(_3123 / fma(-2.0, _3279, 1.0), 1.0);
                                                                        }
                                                                        _9733 = (_9731 < 0.5) ? 0.0 : 1.0;
                                                                        break;
                                                                    }
                                                                } while(false);
                                                                _9746 = float3(_9727, _9730, _9733) * 1.0;
                                                                break;
                                                            }
                                                            else
                                                            {
                                                                if (_9496 == 11)
                                                                {
                                                                    _9746 = float3(fast::max(_2180.x, _1904.x), fast::max(_2180.y, _1904.y), fast::max(_2180.z, _1904.z)) * 1.0;
                                                                    break;
                                                                }
                                                                else
                                                                {
                                                                    if (_9496 == 12)
                                                                    {
                                                                        _9746 = fast::max((_2182 + _2180) - float3(1.0), float3(0.0)) * 1.0;
                                                                        break;
                                                                    }
                                                                    else
                                                                    {
                                                                        if (_9496 == 13)
                                                                        {
                                                                            _9746 = fast::min(_2182 + _2180, float3(1.0)) * 1.0;
                                                                            break;
                                                                        }
                                                                        else
                                                                        {
                                                                            if (_9496 == 14)
                                                                            {
                                                                                float _3381 = _1904.x;
                                                                                float _3383 = _2180.x;
                                                                                float _9722;
                                                                                if (_3383 < 0.5)
                                                                                {
                                                                                    _9722 = fast::max(fma(2.0, _3383, _3381) - 1.0, 0.0);
                                                                                }
                                                                                else
                                                                                {
                                                                                    _9722 = fast::min(fma(2.0, _3383 - 0.5, _3381), 1.0);
                                                                                }
                                                                                float _3386 = _1904.y;
                                                                                float _3388 = _2180.y;
                                                                                float _9723;
                                                                                if (_3388 < 0.5)
                                                                                {
                                                                                    _9723 = fast::max(fma(2.0, _3388, _3386) - 1.0, 0.0);
                                                                                }
                                                                                else
                                                                                {
                                                                                    _9723 = fast::min(fma(2.0, _3388 - 0.5, _3386), 1.0);
                                                                                }
                                                                                float _3391 = _1904.z;
                                                                                float _3393 = _2180.z;
                                                                                float _9724;
                                                                                if (_3393 < 0.5)
                                                                                {
                                                                                    _9724 = fast::max(fma(2.0, _3393, _3391) - 1.0, 0.0);
                                                                                }
                                                                                else
                                                                                {
                                                                                    _9724 = fast::min(fma(2.0, _3393 - 0.5, _3391), 1.0);
                                                                                }
                                                                                _9746 = float3(_9722, _9723, _9724) * 1.0;
                                                                                break;
                                                                            }
                                                                            else
                                                                            {
                                                                                if (_9496 == 15)
                                                                                {
                                                                                    _9746 = (_2182 * _2180) * 1.0;
                                                                                    break;
                                                                                }
                                                                                else
                                                                                {
                                                                                    if (_9496 == 16)
                                                                                    {
                                                                                        _9746 = (float3(1.0) - abs((float3(1.0) - _2182) - _2180)) * 1.0;
                                                                                        break;
                                                                                    }
                                                                                    else
                                                                                    {
                                                                                        if (_9496 == 17)
                                                                                        {
                                                                                            float _3523 = _1904.x;
                                                                                            float _3525 = _2180.x;
                                                                                            float _9719;
                                                                                            if (_3523 < 0.5)
                                                                                            {
                                                                                                _9719 = (2.0 * _3523) * _3525;
                                                                                            }
                                                                                            else
                                                                                            {
                                                                                                _9719 = fma((1.0 - _3523) * (-2.0), 1.0 - _3525, 1.0);
                                                                                            }
                                                                                            float _3528 = _1904.y;
                                                                                            float _3530 = _2180.y;
                                                                                            float _9720;
                                                                                            if (_3528 < 0.5)
                                                                                            {
                                                                                                _9720 = (2.0 * _3528) * _3530;
                                                                                            }
                                                                                            else
                                                                                            {
                                                                                                _9720 = fma((1.0 - _3528) * (-2.0), 1.0 - _3530, 1.0);
                                                                                            }
                                                                                            float _3533 = _1904.z;
                                                                                            float _3535 = _2180.z;
                                                                                            float _9721;
                                                                                            if (_3533 < 0.5)
                                                                                            {
                                                                                                _9721 = (2.0 * _3533) * _3535;
                                                                                            }
                                                                                            else
                                                                                            {
                                                                                                _9721 = fma((1.0 - _3533) * (-2.0), 1.0 - _3535, 1.0);
                                                                                            }
                                                                                            _9746 = float3(_9719, _9720, _9721) * 1.0;
                                                                                            break;
                                                                                        }
                                                                                        else
                                                                                        {
                                                                                            if (_9496 == 18)
                                                                                            {
                                                                                                _9746 = ((fast::min(_2182, _2180) - fast::max(_2182, _2180)) + float3(1.0)) * 1.0;
                                                                                                break;
                                                                                            }
                                                                                            else
                                                                                            {
                                                                                                if (_9496 == 19)
                                                                                                {
                                                                                                    float _3617 = _1904.x;
                                                                                                    float _3619 = _2180.x;
                                                                                                    float _9716;
                                                                                                    if (_3619 < 0.5)
                                                                                                    {
                                                                                                        _9716 = fast::min(2.0 * _3619, _3617);
                                                                                                    }
                                                                                                    else
                                                                                                    {
                                                                                                        _9716 = fast::max(2.0 * (_3619 - 0.5), _3617);
                                                                                                    }
                                                                                                    float _3622 = _1904.y;
                                                                                                    float _3624 = _2180.y;
                                                                                                    float _9717;
                                                                                                    if (_3624 < 0.5)
                                                                                                    {
                                                                                                        _9717 = fast::min(2.0 * _3624, _3622);
                                                                                                    }
                                                                                                    else
                                                                                                    {
                                                                                                        _9717 = fast::max(2.0 * (_3624 - 0.5), _3622);
                                                                                                    }
                                                                                                    float _3627 = _1904.z;
                                                                                                    float _3629 = _2180.z;
                                                                                                    float _9718;
                                                                                                    if (_3629 < 0.5)
                                                                                                    {
                                                                                                        _9718 = fast::min(2.0 * _3629, _3627);
                                                                                                    }
                                                                                                    else
                                                                                                    {
                                                                                                        _9718 = fast::max(2.0 * (_3629 - 0.5), _3627);
                                                                                                    }
                                                                                                    _9746 = float3(_9716, _9717, _9718) * 1.0;
                                                                                                    break;
                                                                                                }
                                                                                                else
                                                                                                {
                                                                                                    if (_9496 == 20)
                                                                                                    {
                                                                                                        float _3737 = _1904.x;
                                                                                                        float _3739 = _2180.x;
                                                                                                        float _9713;
                                                                                                        if (_3739 == 1.0)
                                                                                                        {
                                                                                                            _9713 = _3739;
                                                                                                        }
                                                                                                        else
                                                                                                        {
                                                                                                            _9713 = fast::min((_3737 * _3737) / (1.0 - _3739), 1.0);
                                                                                                        }
                                                                                                        float _3742 = _1904.y;
                                                                                                        float _3744 = _2180.y;
                                                                                                        float _9714;
                                                                                                        if (_3744 == 1.0)
                                                                                                        {
                                                                                                            _9714 = _3744;
                                                                                                        }
                                                                                                        else
                                                                                                        {
                                                                                                            _9714 = fast::min((_3742 * _3742) / (1.0 - _3744), 1.0);
                                                                                                        }
                                                                                                        float _3747 = _1904.z;
                                                                                                        float _3749 = _2180.z;
                                                                                                        float _9715;
                                                                                                        if (_3749 == 1.0)
                                                                                                        {
                                                                                                            _9715 = _3749;
                                                                                                        }
                                                                                                        else
                                                                                                        {
                                                                                                            _9715 = fast::min((_3747 * _3747) / (1.0 - _3749), 1.0);
                                                                                                        }
                                                                                                        _9746 = float3(_9713, _9714, _9715) * 1.0;
                                                                                                        break;
                                                                                                    }
                                                                                                    else
                                                                                                    {
                                                                                                        if (_9496 == 21)
                                                                                                        {
                                                                                                            _9746 = float3(fma(_1904.x - 1.0, 1.0 - _2180.x, 1.0), fma(_1904.y - 1.0, 1.0 - _2180.y, 1.0), fma(_1904.z - 1.0, 1.0 - _2180.z, 1.0)) * 1.0;
                                                                                                            break;
                                                                                                        }
                                                                                                        else
                                                                                                        {
                                                                                                            if (_9496 == 22)
                                                                                                            {
                                                                                                                float _3860 = _1904.x;
                                                                                                                float _3862 = _2180.x;
                                                                                                                float _9710;
                                                                                                                if (_3862 < 0.5)
                                                                                                                {
                                                                                                                    _9710 = fma(2.0 * _3860, _3862, (_3860 * _3860) * fma(-2.0, _3862, 1.0));
                                                                                                                }
                                                                                                                else
                                                                                                                {
                                                                                                                    _9710 = fma(sqrt(_3860), fma(2.0, _3862, -1.0), (2.0 * _3860) * (1.0 - _3862));
                                                                                                                }
                                                                                                                float _3865 = _1904.y;
                                                                                                                float _3867 = _2180.y;
                                                                                                                float _9711;
                                                                                                                if (_3867 < 0.5)
                                                                                                                {
                                                                                                                    _9711 = fma(2.0 * _3865, _3867, (_3865 * _3865) * fma(-2.0, _3867, 1.0));
                                                                                                                }
                                                                                                                else
                                                                                                                {
                                                                                                                    _9711 = fma(sqrt(_3865), fma(2.0, _3867, -1.0), (2.0 * _3865) * (1.0 - _3867));
                                                                                                                }
                                                                                                                float _3870 = _1904.z;
                                                                                                                float _3872 = _2180.z;
                                                                                                                float _9712;
                                                                                                                if (_3872 < 0.5)
                                                                                                                {
                                                                                                                    _9712 = fma(2.0 * _3870, _3872, (_3870 * _3870) * fma(-2.0, _3872, 1.0));
                                                                                                                }
                                                                                                                else
                                                                                                                {
                                                                                                                    _9712 = fma(sqrt(_3870), fma(2.0, _3872, -1.0), (2.0 * _3870) * (1.0 - _3872));
                                                                                                                }
                                                                                                                _9746 = float3(_9710, _9711, _9712) * 1.0;
                                                                                                                break;
                                                                                                            }
                                                                                                            else
                                                                                                            {
                                                                                                                if (_9496 == 23)
                                                                                                                {
                                                                                                                    _9746 = fast::max((_2182 + _2180) - float3(1.0), float3(0.0)) * 1.0;
                                                                                                                    break;
                                                                                                                }
                                                                                                                else
                                                                                                                {
                                                                                                                    if (_9496 == 24)
                                                                                                                    {
                                                                                                                        float _3990 = _1904.x;
                                                                                                                        float _3992 = _2180.x;
                                                                                                                        float _9703;
                                                                                                                        if (_3992 < 0.5)
                                                                                                                        {
                                                                                                                            float _4016 = 2.0 * _3992;
                                                                                                                            float _9702;
                                                                                                                            if (_4016 == 0.0)
                                                                                                                            {
                                                                                                                                _9702 = _4016;
                                                                                                                            }
                                                                                                                            else
                                                                                                                            {
                                                                                                                                _9702 = fast::max(1.0 - ((1.0 - _3990) / _4016), 0.0);
                                                                                                                            }
                                                                                                                            _9703 = _9702;
                                                                                                                        }
                                                                                                                        else
                                                                                                                        {
                                                                                                                            float _4021 = _3992 - 0.5;
                                                                                                                            float _4022 = 2.0 * _4021;
                                                                                                                            float _9701;
                                                                                                                            if (_4022 == 1.0)
                                                                                                                            {
                                                                                                                                _9701 = _4022;
                                                                                                                            }
                                                                                                                            else
                                                                                                                            {
                                                                                                                                _9701 = fast::min(_3990 / fma(-2.0, _4021, 1.0), 1.0);
                                                                                                                            }
                                                                                                                            _9703 = _9701;
                                                                                                                        }
                                                                                                                        float _3995 = _1904.y;
                                                                                                                        float _3997 = _2180.y;
                                                                                                                        float _9706;
                                                                                                                        if (_3997 < 0.5)
                                                                                                                        {
                                                                                                                            float _4069 = 2.0 * _3997;
                                                                                                                            float _9705;
                                                                                                                            if (_4069 == 0.0)
                                                                                                                            {
                                                                                                                                _9705 = _4069;
                                                                                                                            }
                                                                                                                            else
                                                                                                                            {
                                                                                                                                _9705 = fast::max(1.0 - ((1.0 - _3995) / _4069), 0.0);
                                                                                                                            }
                                                                                                                            _9706 = _9705;
                                                                                                                        }
                                                                                                                        else
                                                                                                                        {
                                                                                                                            float _4074 = _3997 - 0.5;
                                                                                                                            float _4075 = 2.0 * _4074;
                                                                                                                            float _9704;
                                                                                                                            if (_4075 == 1.0)
                                                                                                                            {
                                                                                                                                _9704 = _4075;
                                                                                                                            }
                                                                                                                            else
                                                                                                                            {
                                                                                                                                _9704 = fast::min(_3995 / fma(-2.0, _4074, 1.0), 1.0);
                                                                                                                            }
                                                                                                                            _9706 = _9704;
                                                                                                                        }
                                                                                                                        float _4000 = _1904.z;
                                                                                                                        float _4002 = _2180.z;
                                                                                                                        float _9709;
                                                                                                                        if (_4002 < 0.5)
                                                                                                                        {
                                                                                                                            float _4122 = 2.0 * _4002;
                                                                                                                            float _9708;
                                                                                                                            if (_4122 == 0.0)
                                                                                                                            {
                                                                                                                                _9708 = _4122;
                                                                                                                            }
                                                                                                                            else
                                                                                                                            {
                                                                                                                                _9708 = fast::max(1.0 - ((1.0 - _4000) / _4122), 0.0);
                                                                                                                            }
                                                                                                                            _9709 = _9708;
                                                                                                                        }
                                                                                                                        else
                                                                                                                        {
                                                                                                                            float _4127 = _4002 - 0.5;
                                                                                                                            float _4128 = 2.0 * _4127;
                                                                                                                            float _9707;
                                                                                                                            if (_4128 == 1.0)
                                                                                                                            {
                                                                                                                                _9707 = _4128;
                                                                                                                            }
                                                                                                                            else
                                                                                                                            {
                                                                                                                                _9707 = fast::min(_4000 / fma(-2.0, _4127, 1.0), 1.0);
                                                                                                                            }
                                                                                                                            _9709 = _9707;
                                                                                                                        }
                                                                                                                        _9746 = float3(_9703, _9706, _9709) * 1.0;
                                                                                                                        break;
                                                                                                                    }
                                                                                                                    else
                                                                                                                    {
                                                                                                                        if (_9496 == 25)
                                                                                                                        {
                                                                                                                            float _4193 = _2180.x;
                                                                                                                            float _4195 = _2180.y;
                                                                                                                            float _4198 = _2180.z;
                                                                                                                            float _4199 = fast::min(fast::min(_4193, _4195), _4198);
                                                                                                                            float _4207 = fast::max(fast::max(_4193, _4195), _4198);
                                                                                                                            float _4210 = _4207 - _4199;
                                                                                                                            float _4213 = _4207 + _4199;
                                                                                                                            float _4214 = _4213 * 0.5;
                                                                                                                            float3 _8516 = _9029;
                                                                                                                            _8516.z = _4214;
                                                                                                                            bool _4217 = _4210 == 0.0;
                                                                                                                            float3 _9611;
                                                                                                                            if (_4217)
                                                                                                                            {
                                                                                                                                _9611 = float3(0.0, 0.0, _4214);
                                                                                                                            }
                                                                                                                            else
                                                                                                                            {
                                                                                                                                float3 _9607;
                                                                                                                                if (_4214 < 0.5)
                                                                                                                                {
                                                                                                                                    float3 _8523 = _8516;
                                                                                                                                    _8523.y = _4210 / _4213;
                                                                                                                                    _9607 = _8523;
                                                                                                                                }
                                                                                                                                else
                                                                                                                                {
                                                                                                                                    float3 _8525 = _8516;
                                                                                                                                    _8525.y = _4210 / ((2.0 - _4207) - _4199);
                                                                                                                                    _9607 = _8525;
                                                                                                                                }
                                                                                                                                float _4247 = _4210 * 0.5;
                                                                                                                                float _4250 = fma(_4207 - _4193, 0.16666667163372039794921875, _4247) / _4210;
                                                                                                                                float _4260 = fma(_4207 - _4195, 0.16666667163372039794921875, _4247) / _4210;
                                                                                                                                float _4270 = fma(_4207 - _4198, 0.16666667163372039794921875, _4247) / _4210;
                                                                                                                                float3 _9608;
                                                                                                                                if (_4193 == _4207)
                                                                                                                                {
                                                                                                                                    float3 _8531 = _9607;
                                                                                                                                    _8531.x = _4270 - _4260;
                                                                                                                                    _9608 = _8531;
                                                                                                                                }
                                                                                                                                else
                                                                                                                                {
                                                                                                                                    float3 _9609;
                                                                                                                                    if (_4195 == _4207)
                                                                                                                                    {
                                                                                                                                        float3 _8534 = _9607;
                                                                                                                                        _8534.x = (0.3333333432674407958984375 + _4250) - _4270;
                                                                                                                                        _9609 = _8534;
                                                                                                                                    }
                                                                                                                                    else
                                                                                                                                    {
                                                                                                                                        float3 _9610;
                                                                                                                                        if (_4198 == _4207)
                                                                                                                                        {
                                                                                                                                            float3 _8537 = _9607;
                                                                                                                                            _8537.x = (0.666666686534881591796875 + _4260) - _4250;
                                                                                                                                            _9610 = _8537;
                                                                                                                                        }
                                                                                                                                        else
                                                                                                                                        {
                                                                                                                                            _9610 = _9607;
                                                                                                                                        }
                                                                                                                                        _9609 = _9610;
                                                                                                                                    }
                                                                                                                                    _9608 = _9609;
                                                                                                                                }
                                                                                                                                float3 _9612;
                                                                                                                                if (_9608.x < 0.0)
                                                                                                                                {
                                                                                                                                    float3 _8541 = _9608;
                                                                                                                                    _8541.x = _9608.x + 1.0;
                                                                                                                                    _9612 = _8541;
                                                                                                                                }
                                                                                                                                else
                                                                                                                                {
                                                                                                                                    float3 _9613;
                                                                                                                                    if (_9608.x > 1.0)
                                                                                                                                    {
                                                                                                                                        float3 _8545 = _9608;
                                                                                                                                        _8545.x = _9608.x - 1.0;
                                                                                                                                        _9613 = _8545;
                                                                                                                                    }
                                                                                                                                    else
                                                                                                                                    {
                                                                                                                                        _9613 = _9608;
                                                                                                                                    }
                                                                                                                                    _9612 = _9613;
                                                                                                                                }
                                                                                                                                _9611 = _9612;
                                                                                                                            }
                                                                                                                            float3 _9633;
                                                                                                                            if (_4217)
                                                                                                                            {
                                                                                                                                _9633 = float3(0.0, 0.0, _4214);
                                                                                                                            }
                                                                                                                            else
                                                                                                                            {
                                                                                                                                _9633 = _8516;
                                                                                                                            }
                                                                                                                            float3 _9700;
                                                                                                                            if (_9611.y == 0.0)
                                                                                                                            {
                                                                                                                                _9700 = float3(_9633.z);
                                                                                                                            }
                                                                                                                            else
                                                                                                                            {
                                                                                                                                float _9636;
                                                                                                                                if (_9633.z < 0.5)
                                                                                                                                {
                                                                                                                                    _9636 = _9633.z * (1.0 + _9611.y);
                                                                                                                                }
                                                                                                                                else
                                                                                                                                {
                                                                                                                                    _9636 = fma(-_9611.y, _9633.z, _9633.z + _9611.y);
                                                                                                                                }
                                                                                                                                float _4518 = fma(2.0, _9633.z, -_9636);
                                                                                                                                float _4521 = _9611.x + 0.3333333432674407958984375;
                                                                                                                                float _9637;
                                                                                                                                if (_4521 < 0.0)
                                                                                                                                {
                                                                                                                                    _9637 = _9611.x + 1.33333337306976318359375;
                                                                                                                                }
                                                                                                                                else
                                                                                                                                {
                                                                                                                                    float _9638;
                                                                                                                                    if (_4521 > 1.0)
                                                                                                                                    {
                                                                                                                                        _9638 = _9611.x + (-0.66666662693023681640625);
                                                                                                                                    }
                                                                                                                                    else
                                                                                                                                    {
                                                                                                                                        _9638 = _4521;
                                                                                                                                    }
                                                                                                                                    _9637 = _9638;
                                                                                                                                }
                                                                                                                                float _9639;
                                                                                                                                if ((6.0 * _9637) < 1.0)
                                                                                                                                {
                                                                                                                                    _9639 = fma((_9636 - _4518) * 6.0, _9637, _4518);
                                                                                                                                }
                                                                                                                                else
                                                                                                                                {
                                                                                                                                    float _9640;
                                                                                                                                    if ((2.0 * _9637) < 1.0)
                                                                                                                                    {
                                                                                                                                        _9640 = _9636;
                                                                                                                                    }
                                                                                                                                    else
                                                                                                                                    {
                                                                                                                                        float _9641;
                                                                                                                                        if ((3.0 * _9637) < 2.0)
                                                                                                                                        {
                                                                                                                                            _9641 = fma((_9636 - _4518) * (0.666666686534881591796875 - _9637), 6.0, _4518);
                                                                                                                                        }
                                                                                                                                        else
                                                                                                                                        {
                                                                                                                                            _9641 = _4518;
                                                                                                                                        }
                                                                                                                                        _9640 = _9641;
                                                                                                                                    }
                                                                                                                                    _9639 = _9640;
                                                                                                                                }
                                                                                                                                float _9675;
                                                                                                                                if (_9611.x < 0.0)
                                                                                                                                {
                                                                                                                                    _9675 = _9611.x + 1.0;
                                                                                                                                }
                                                                                                                                else
                                                                                                                                {
                                                                                                                                    float _9676;
                                                                                                                                    if (_9611.x > 1.0)
                                                                                                                                    {
                                                                                                                                        _9676 = _9611.x - 1.0;
                                                                                                                                    }
                                                                                                                                    else
                                                                                                                                    {
                                                                                                                                        _9676 = _9611.x;
                                                                                                                                    }
                                                                                                                                    _9675 = _9676;
                                                                                                                                }
                                                                                                                                float _9677;
                                                                                                                                if ((6.0 * _9675) < 1.0)
                                                                                                                                {
                                                                                                                                    _9677 = fma((_9636 - _4518) * 6.0, _9675, _4518);
                                                                                                                                }
                                                                                                                                else
                                                                                                                                {
                                                                                                                                    float _9678;
                                                                                                                                    if ((2.0 * _9675) < 1.0)
                                                                                                                                    {
                                                                                                                                        _9678 = _9636;
                                                                                                                                    }
                                                                                                                                    else
                                                                                                                                    {
                                                                                                                                        float _9679;
                                                                                                                                        if ((3.0 * _9675) < 2.0)
                                                                                                                                        {
                                                                                                                                            _9679 = fma((_9636 - _4518) * (0.666666686534881591796875 - _9675), 6.0, _4518);
                                                                                                                                        }
                                                                                                                                        else
                                                                                                                                        {
                                                                                                                                            _9679 = _4518;
                                                                                                                                        }
                                                                                                                                        _9678 = _9679;
                                                                                                                                    }
                                                                                                                                    _9677 = _9678;
                                                                                                                                }
                                                                                                                                float _4534 = _9611.x - 0.3333333432674407958984375;
                                                                                                                                float _9690;
                                                                                                                                if (_4534 < 0.0)
                                                                                                                                {
                                                                                                                                    _9690 = _9611.x + 0.66666662693023681640625;
                                                                                                                                }
                                                                                                                                else
                                                                                                                                {
                                                                                                                                    float _9691;
                                                                                                                                    if (_4534 > 1.0)
                                                                                                                                    {
                                                                                                                                        _9691 = _9611.x - 1.33333337306976318359375;
                                                                                                                                    }
                                                                                                                                    else
                                                                                                                                    {
                                                                                                                                        _9691 = _4534;
                                                                                                                                    }
                                                                                                                                    _9690 = _9691;
                                                                                                                                }
                                                                                                                                float _9692;
                                                                                                                                if ((6.0 * _9690) < 1.0)
                                                                                                                                {
                                                                                                                                    _9692 = fma((_9636 - _4518) * 6.0, _9690, _4518);
                                                                                                                                }
                                                                                                                                else
                                                                                                                                {
                                                                                                                                    float _9693;
                                                                                                                                    if ((2.0 * _9690) < 1.0)
                                                                                                                                    {
                                                                                                                                        _9693 = _9636;
                                                                                                                                    }
                                                                                                                                    else
                                                                                                                                    {
                                                                                                                                        float _9694;
                                                                                                                                        if ((3.0 * _9690) < 2.0)
                                                                                                                                        {
                                                                                                                                            _9694 = fma((_9636 - _4518) * (0.666666686534881591796875 - _9690), 6.0, _4518);
                                                                                                                                        }
                                                                                                                                        else
                                                                                                                                        {
                                                                                                                                            _9694 = _4518;
                                                                                                                                        }
                                                                                                                                        _9693 = _9694;
                                                                                                                                    }
                                                                                                                                    _9692 = _9693;
                                                                                                                                }
                                                                                                                                _9700 = float3(_9639, _9677, _9692);
                                                                                                                            }
                                                                                                                            _9746 = _9700;
                                                                                                                            break;
                                                                                                                        }
                                                                                                                        else
                                                                                                                        {
                                                                                                                            if (_9496 == 26)
                                                                                                                            {
                                                                                                                                float _4730 = _2180.x;
                                                                                                                                float _4732 = _2180.y;
                                                                                                                                float _4735 = _2180.z;
                                                                                                                                float _4736 = fast::min(fast::min(_4730, _4732), _4735);
                                                                                                                                float _4744 = fast::max(fast::max(_4730, _4732), _4735);
                                                                                                                                float _4747 = _4744 - _4736;
                                                                                                                                float _4750 = _4744 + _4736;
                                                                                                                                float _4751 = _4750 * 0.5;
                                                                                                                                float3 _8612 = _9029;
                                                                                                                                _8612.z = _4751;
                                                                                                                                bool _4754 = _4747 == 0.0;
                                                                                                                                float3 _9509;
                                                                                                                                if (_4754)
                                                                                                                                {
                                                                                                                                    _9509 = float3(0.0, 0.0, _4751);
                                                                                                                                }
                                                                                                                                else
                                                                                                                                {
                                                                                                                                    float3 _9505;
                                                                                                                                    if (_4751 < 0.5)
                                                                                                                                    {
                                                                                                                                        float3 _8619 = _8612;
                                                                                                                                        _8619.y = _4747 / _4750;
                                                                                                                                        _9505 = _8619;
                                                                                                                                    }
                                                                                                                                    else
                                                                                                                                    {
                                                                                                                                        float3 _8621 = _8612;
                                                                                                                                        _8621.y = _4747 / ((2.0 - _4744) - _4736);
                                                                                                                                        _9505 = _8621;
                                                                                                                                    }
                                                                                                                                    _9509 = _9505;
                                                                                                                                }
                                                                                                                                float3 _9531;
                                                                                                                                if (_4754)
                                                                                                                                {
                                                                                                                                    _9531 = float3(0.0, 0.0, _4751);
                                                                                                                                }
                                                                                                                                else
                                                                                                                                {
                                                                                                                                    float _4927 = _4747 * 0.5;
                                                                                                                                    float _4930 = fma(_4744 - _4730, 0.16666667163372039794921875, _4927) / _4747;
                                                                                                                                    float _4940 = fma(_4744 - _4732, 0.16666667163372039794921875, _4927) / _4747;
                                                                                                                                    float _4950 = fma(_4744 - _4735, 0.16666667163372039794921875, _4927) / _4747;
                                                                                                                                    float3 _9528;
                                                                                                                                    if (_4730 == _4744)
                                                                                                                                    {
                                                                                                                                        float3 _8664 = _10064;
                                                                                                                                        _8664.x = _4950 - _4940;
                                                                                                                                        _9528 = _8664;
                                                                                                                                    }
                                                                                                                                    else
                                                                                                                                    {
                                                                                                                                        float3 _9529;
                                                                                                                                        if (_4732 == _4744)
                                                                                                                                        {
                                                                                                                                            float3 _8667 = _10064;
                                                                                                                                            _8667.x = (0.3333333432674407958984375 + _4930) - _4950;
                                                                                                                                            _9529 = _8667;
                                                                                                                                        }
                                                                                                                                        else
                                                                                                                                        {
                                                                                                                                            float3 _9530;
                                                                                                                                            if (_4735 == _4744)
                                                                                                                                            {
                                                                                                                                                float3 _8670 = _10064;
                                                                                                                                                _8670.x = (0.666666686534881591796875 + _4940) - _4930;
                                                                                                                                                _9530 = _8670;
                                                                                                                                            }
                                                                                                                                            else
                                                                                                                                            {
                                                                                                                                                _9530 = _8612;
                                                                                                                                            }
                                                                                                                                            _9529 = _9530;
                                                                                                                                        }
                                                                                                                                        _9528 = _9529;
                                                                                                                                    }
                                                                                                                                    float3 _9532;
                                                                                                                                    if (_9528.x < 0.0)
                                                                                                                                    {
                                                                                                                                        float3 _8674 = _10064;
                                                                                                                                        _8674.x = _9528.x + 1.0;
                                                                                                                                        _9532 = _8674;
                                                                                                                                    }
                                                                                                                                    else
                                                                                                                                    {
                                                                                                                                        float3 _9533;
                                                                                                                                        if (_9528.x > 1.0)
                                                                                                                                        {
                                                                                                                                            float3 _8678 = _10064;
                                                                                                                                            _8678.x = _9528.x - 1.0;
                                                                                                                                            _9533 = _8678;
                                                                                                                                        }
                                                                                                                                        else
                                                                                                                                        {
                                                                                                                                            _9533 = _9528;
                                                                                                                                        }
                                                                                                                                        _9532 = _9533;
                                                                                                                                    }
                                                                                                                                    _9531 = _9532;
                                                                                                                                }
                                                                                                                                float3 _9598;
                                                                                                                                if (_9509.y == 0.0)
                                                                                                                                {
                                                                                                                                    _9598 = float3(_9509.z);
                                                                                                                                }
                                                                                                                                else
                                                                                                                                {
                                                                                                                                    float _9534;
                                                                                                                                    if (_9509.z < 0.5)
                                                                                                                                    {
                                                                                                                                        _9534 = _9509.z * (1.0 + _9509.y);
                                                                                                                                    }
                                                                                                                                    else
                                                                                                                                    {
                                                                                                                                        _9534 = fma(-_9509.y, _9509.z, _9509.z + _9509.y);
                                                                                                                                    }
                                                                                                                                    float _5055 = fma(2.0, _9509.z, -_9534);
                                                                                                                                    float _5058 = _9531.x + 0.3333333432674407958984375;
                                                                                                                                    float _9535;
                                                                                                                                    if (_5058 < 0.0)
                                                                                                                                    {
                                                                                                                                        _9535 = _9531.x + 1.33333337306976318359375;
                                                                                                                                    }
                                                                                                                                    else
                                                                                                                                    {
                                                                                                                                        float _9536;
                                                                                                                                        if (_5058 > 1.0)
                                                                                                                                        {
                                                                                                                                            _9536 = _9531.x + (-0.66666662693023681640625);
                                                                                                                                        }
                                                                                                                                        else
                                                                                                                                        {
                                                                                                                                            _9536 = _5058;
                                                                                                                                        }
                                                                                                                                        _9535 = _9536;
                                                                                                                                    }
                                                                                                                                    float _9537;
                                                                                                                                    if ((6.0 * _9535) < 1.0)
                                                                                                                                    {
                                                                                                                                        _9537 = fma((_9534 - _5055) * 6.0, _9535, _5055);
                                                                                                                                    }
                                                                                                                                    else
                                                                                                                                    {
                                                                                                                                        float _9538;
                                                                                                                                        if ((2.0 * _9535) < 1.0)
                                                                                                                                        {
                                                                                                                                            _9538 = _9534;
                                                                                                                                        }
                                                                                                                                        else
                                                                                                                                        {
                                                                                                                                            float _9539;
                                                                                                                                            if ((3.0 * _9535) < 2.0)
                                                                                                                                            {
                                                                                                                                                _9539 = fma((_9534 - _5055) * (0.666666686534881591796875 - _9535), 6.0, _5055);
                                                                                                                                            }
                                                                                                                                            else
                                                                                                                                            {
                                                                                                                                                _9539 = _5055;
                                                                                                                                            }
                                                                                                                                            _9538 = _9539;
                                                                                                                                        }
                                                                                                                                        _9537 = _9538;
                                                                                                                                    }
                                                                                                                                    float _9573;
                                                                                                                                    if (_9531.x < 0.0)
                                                                                                                                    {
                                                                                                                                        _9573 = _9531.x + 1.0;
                                                                                                                                    }
                                                                                                                                    else
                                                                                                                                    {
                                                                                                                                        float _9574;
                                                                                                                                        if (_9531.x > 1.0)
                                                                                                                                        {
                                                                                                                                            _9574 = _9531.x - 1.0;
                                                                                                                                        }
                                                                                                                                        else
                                                                                                                                        {
                                                                                                                                            _9574 = _9531.x;
                                                                                                                                        }
                                                                                                                                        _9573 = _9574;
                                                                                                                                    }
                                                                                                                                    float _9575;
                                                                                                                                    if ((6.0 * _9573) < 1.0)
                                                                                                                                    {
                                                                                                                                        _9575 = fma((_9534 - _5055) * 6.0, _9573, _5055);
                                                                                                                                    }
                                                                                                                                    else
                                                                                                                                    {
                                                                                                                                        float _9576;
                                                                                                                                        if ((2.0 * _9573) < 1.0)
                                                                                                                                        {
                                                                                                                                            _9576 = _9534;
                                                                                                                                        }
                                                                                                                                        else
                                                                                                                                        {
                                                                                                                                            float _9577;
                                                                                                                                            if ((3.0 * _9573) < 2.0)
                                                                                                                                            {
                                                                                                                                                _9577 = fma((_9534 - _5055) * (0.666666686534881591796875 - _9573), 6.0, _5055);
                                                                                                                                            }
                                                                                                                                            else
                                                                                                                                            {
                                                                                                                                                _9577 = _5055;
                                                                                                                                            }
                                                                                                                                            _9576 = _9577;
                                                                                                                                        }
                                                                                                                                        _9575 = _9576;
                                                                                                                                    }
                                                                                                                                    float _5071 = _9531.x - 0.3333333432674407958984375;
                                                                                                                                    float _9588;
                                                                                                                                    if (_5071 < 0.0)
                                                                                                                                    {
                                                                                                                                        _9588 = _9531.x + 0.66666662693023681640625;
                                                                                                                                    }
                                                                                                                                    else
                                                                                                                                    {
                                                                                                                                        float _9589;
                                                                                                                                        if (_5071 > 1.0)
                                                                                                                                        {
                                                                                                                                            _9589 = _9531.x - 1.33333337306976318359375;
                                                                                                                                        }
                                                                                                                                        else
                                                                                                                                        {
                                                                                                                                            _9589 = _5071;
                                                                                                                                        }
                                                                                                                                        _9588 = _9589;
                                                                                                                                    }
                                                                                                                                    float _9590;
                                                                                                                                    if ((6.0 * _9588) < 1.0)
                                                                                                                                    {
                                                                                                                                        _9590 = fma((_9534 - _5055) * 6.0, _9588, _5055);
                                                                                                                                    }
                                                                                                                                    else
                                                                                                                                    {
                                                                                                                                        float _9591;
                                                                                                                                        if ((2.0 * _9588) < 1.0)
                                                                                                                                        {
                                                                                                                                            _9591 = _9534;
                                                                                                                                        }
                                                                                                                                        else
                                                                                                                                        {
                                                                                                                                            float _9592;
                                                                                                                                            if ((3.0 * _9588) < 2.0)
                                                                                                                                            {
                                                                                                                                                _9592 = fma((_9534 - _5055) * (0.666666686534881591796875 - _9588), 6.0, _5055);
                                                                                                                                            }
                                                                                                                                            else
                                                                                                                                            {
                                                                                                                                                _9592 = _5055;
                                                                                                                                            }
                                                                                                                                            _9591 = _9592;
                                                                                                                                        }
                                                                                                                                        _9590 = _9591;
                                                                                                                                    }
                                                                                                                                    _9598 = float3(_9537, _9575, _9590);
                                                                                                                                }
                                                                                                                                _9746 = _9598;
                                                                                                                                break;
                                                                                                                            }
                                                                                                                            else
                                                                                                                            {
                                                                                                                                _9746 = _2182;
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
                    }
                } while(false);
                _9967 = float4((_2182 * (1.0 - _2175)) + (_9746 * _2175), 1.0);
                break;
            } while(false);
            _9969 = _9967;
        }
        else
        {
            float4 _9494;
            do
            {
                float2 _5269 = in.texCoord * _1934;
                float _5380 = cos(_9019);
                float _5382 = sin(_9019);
                float _5396 = _1951.x;
                float _5401 = _1951.y;
                float3 _5404 = float3x3(float3(_5380, -_5382, 0.0), float3(_5382, _5380, 0.0), float3(0.0, 0.0, 1.0)) * float3(_5269.x - _5396, _5269.y - _5401, 1.0);
                float2 _5432 = ((float2(_5404.x + _5396, _5404.y + _5401) - _1951) / (buffer.fullBlendTexSize * _9015)) + float2(0.5);
                float _5283 = _5432.x;
                bool _5284 = _5283 >= 0.0;
                bool _5290;
                if (_5284)
                {
                    _5290 = _5283 <= 1.0;
                }
                else
                {
                    _5290 = _5284;
                }
                bool _5296;
                if (_5290)
                {
                    _5296 = _5432.y >= 0.0;
                }
                else
                {
                    _5296 = _5290;
                }
                bool _5302;
                if (_5296)
                {
                    _5302 = _5432.y <= 1.0;
                }
                else
                {
                    _5302 = _5296;
                }
                if (!_5302)
                {
                    _9494 = _1909;
                    break;
                }
                float4 _5306 = blendTexture.sample(blendTextureSmplr, _5432);
                float4 _5312 = _5306 * buffer.alphaFactor;
                if (buffer.blendMode < 0)
                {
                    _9494 = _5312;
                    break;
                }
                int _9022;
                if (buffer.blendMode >= 1000)
                {
                    if (_5312.w == 0.0)
                    {
                        _9494 = _5312;
                        break;
                    }
                    _9022 = buffer.blendMode - 1000;
                }
                else
                {
                    _9022 = buffer.blendMode;
                }
                float _5336 = _5312.w;
                float3 _5341 = fast::clamp(_5312.xyz * (1.0 / _5336), float3(0.0), float3(1.0));
                float3 _5343 = _1909.xyz;
                float3 _9273;
                do
                {
                    if (_9022 == 0)
                    {
                        _9273 = _5341 * 1.0;
                        break;
                    }
                    else
                    {
                        if (_9022 == 1)
                        {
                            _9273 = fast::min(_5343 + _5341, float3(1.0)) * 1.0;
                            break;
                        }
                        else
                        {
                            if (_9022 == 2)
                            {
                                _9273 = ((_5343 + _5341) * float3(0.5)) * 1.0;
                                break;
                            }
                            else
                            {
                                if (_9022 == 3)
                                {
                                    float _5914 = _5341.x;
                                    float _9270;
                                    if (_5914 == 0.0)
                                    {
                                        _9270 = _5914;
                                    }
                                    else
                                    {
                                        _9270 = fast::max(1.0 - ((1.0 - _1909.x) / _5914), 0.0);
                                    }
                                    float _5919 = _5341.y;
                                    float _9271;
                                    if (_5919 == 0.0)
                                    {
                                        _9271 = _5919;
                                    }
                                    else
                                    {
                                        _9271 = fast::max(1.0 - ((1.0 - _1909.y) / _5919), 0.0);
                                    }
                                    float _5924 = _5341.z;
                                    float _9272;
                                    if (_5924 == 0.0)
                                    {
                                        _9272 = _5924;
                                    }
                                    else
                                    {
                                        _9272 = fast::max(1.0 - ((1.0 - _1909.z) / _5924), 0.0);
                                    }
                                    _9273 = float3(_9270, _9271, _9272) * 1.0;
                                    break;
                                }
                                else
                                {
                                    if (_9022 == 4)
                                    {
                                        float _5986 = _5341.x;
                                        float _9267;
                                        if (_5986 == 1.0)
                                        {
                                            _9267 = _5986;
                                        }
                                        else
                                        {
                                            _9267 = fast::min(_1909.x / (1.0 - _5986), 1.0);
                                        }
                                        float _5991 = _5341.y;
                                        float _9268;
                                        if (_5991 == 1.0)
                                        {
                                            _9268 = _5991;
                                        }
                                        else
                                        {
                                            _9268 = fast::min(_1909.y / (1.0 - _5991), 1.0);
                                        }
                                        float _5996 = _5341.z;
                                        float _9269;
                                        if (_5996 == 1.0)
                                        {
                                            _9269 = _5996;
                                        }
                                        else
                                        {
                                            _9269 = fast::min(_1909.z / (1.0 - _5996), 1.0);
                                        }
                                        _9273 = float3(_9267, _9268, _9269) * 1.0;
                                        break;
                                    }
                                    else
                                    {
                                        if (_9022 == 5)
                                        {
                                            _9273 = float3(fast::min(_5341.x, _1909.x), fast::min(_5341.y, _1909.y), fast::min(_5341.z, _1909.z)) * 1.0;
                                            break;
                                        }
                                        else
                                        {
                                            if (_9022 == 6)
                                            {
                                                _9273 = abs(_5343 - _5341) * 1.0;
                                                break;
                                            }
                                            else
                                            {
                                                if (_9022 == 7)
                                                {
                                                    _9273 = fma(-(_5343 * 2.0), _5341, _5343 + _5341) * 1.0;
                                                    break;
                                                }
                                                else
                                                {
                                                    if (_9022 == 8)
                                                    {
                                                        float _6115 = _5341.x;
                                                        float _6117 = _1909.x;
                                                        float _9264;
                                                        if (_6117 == 1.0)
                                                        {
                                                            _9264 = _6117;
                                                        }
                                                        else
                                                        {
                                                            _9264 = fast::min((_6115 * _6115) / (1.0 - _6117), 1.0);
                                                        }
                                                        float _6120 = _5341.y;
                                                        float _6122 = _1909.y;
                                                        float _9265;
                                                        if (_6122 == 1.0)
                                                        {
                                                            _9265 = _6122;
                                                        }
                                                        else
                                                        {
                                                            _9265 = fast::min((_6120 * _6120) / (1.0 - _6122), 1.0);
                                                        }
                                                        float _6125 = _5341.z;
                                                        float _6127 = _1909.z;
                                                        float _9266;
                                                        if (_6127 == 1.0)
                                                        {
                                                            _9266 = _6127;
                                                        }
                                                        else
                                                        {
                                                            _9266 = fast::min((_6125 * _6125) / (1.0 - _6127), 1.0);
                                                        }
                                                        _9273 = float3(_9264, _9265, _9266) * 1.0;
                                                        break;
                                                    }
                                                    else
                                                    {
                                                        if (_9022 == 9)
                                                        {
                                                            float _6190 = _1909.x;
                                                            float _6192 = _5341.x;
                                                            float _9261;
                                                            if (_6190 < 0.5)
                                                            {
                                                                _9261 = (2.0 * _6190) * _6192;
                                                            }
                                                            else
                                                            {
                                                                _9261 = fma((1.0 - _6190) * (-2.0), 1.0 - _6192, 1.0);
                                                            }
                                                            float _6195 = _1909.y;
                                                            float _6197 = _5341.y;
                                                            float _9262;
                                                            if (_6195 < 0.5)
                                                            {
                                                                _9262 = (2.0 * _6195) * _6197;
                                                            }
                                                            else
                                                            {
                                                                _9262 = fma((1.0 - _6195) * (-2.0), 1.0 - _6197, 1.0);
                                                            }
                                                            float _6200 = _1909.z;
                                                            float _6202 = _5341.z;
                                                            float _9263;
                                                            if (_6200 < 0.5)
                                                            {
                                                                _9263 = (2.0 * _6200) * _6202;
                                                            }
                                                            else
                                                            {
                                                                _9263 = fma((1.0 - _6200) * (-2.0), 1.0 - _6202, 1.0);
                                                            }
                                                            _9273 = float3(_9261, _9262, _9263) * 1.0;
                                                            break;
                                                        }
                                                        else
                                                        {
                                                            if (_9022 == 10)
                                                            {
                                                                float _6274 = _1909.x;
                                                                float _6276 = _5341.x;
                                                                float _9254;
                                                                do
                                                                {
                                                                    if (_6276 < 0.5)
                                                                    {
                                                                        float _6304 = 2.0 * _6276;
                                                                        float _9253;
                                                                        if (_6304 == 0.0)
                                                                        {
                                                                            _9253 = _6304;
                                                                        }
                                                                        else
                                                                        {
                                                                            _9253 = fast::max(1.0 - ((1.0 - _6274) / _6304), 0.0);
                                                                        }
                                                                        _9254 = (_9253 < 0.5) ? 0.0 : 1.0;
                                                                        break;
                                                                    }
                                                                    else
                                                                    {
                                                                        float _6312 = _6276 - 0.5;
                                                                        float _6313 = 2.0 * _6312;
                                                                        float _9252;
                                                                        if (_6313 == 1.0)
                                                                        {
                                                                            _9252 = _6313;
                                                                        }
                                                                        else
                                                                        {
                                                                            _9252 = fast::min(_6274 / fma(-2.0, _6312, 1.0), 1.0);
                                                                        }
                                                                        _9254 = (_9252 < 0.5) ? 0.0 : 1.0;
                                                                        break;
                                                                    }
                                                                } while(false);
                                                                float _6279 = _1909.y;
                                                                float _6281 = _5341.y;
                                                                float _9257;
                                                                do
                                                                {
                                                                    if (_6281 < 0.5)
                                                                    {
                                                                        float _6368 = 2.0 * _6281;
                                                                        float _9256;
                                                                        if (_6368 == 0.0)
                                                                        {
                                                                            _9256 = _6368;
                                                                        }
                                                                        else
                                                                        {
                                                                            _9256 = fast::max(1.0 - ((1.0 - _6279) / _6368), 0.0);
                                                                        }
                                                                        _9257 = (_9256 < 0.5) ? 0.0 : 1.0;
                                                                        break;
                                                                    }
                                                                    else
                                                                    {
                                                                        float _6376 = _6281 - 0.5;
                                                                        float _6377 = 2.0 * _6376;
                                                                        float _9255;
                                                                        if (_6377 == 1.0)
                                                                        {
                                                                            _9255 = _6377;
                                                                        }
                                                                        else
                                                                        {
                                                                            _9255 = fast::min(_6279 / fma(-2.0, _6376, 1.0), 1.0);
                                                                        }
                                                                        _9257 = (_9255 < 0.5) ? 0.0 : 1.0;
                                                                        break;
                                                                    }
                                                                } while(false);
                                                                float _6284 = _1909.z;
                                                                float _6286 = _5341.z;
                                                                float _9260;
                                                                do
                                                                {
                                                                    if (_6286 < 0.5)
                                                                    {
                                                                        float _6432 = 2.0 * _6286;
                                                                        float _9259;
                                                                        if (_6432 == 0.0)
                                                                        {
                                                                            _9259 = _6432;
                                                                        }
                                                                        else
                                                                        {
                                                                            _9259 = fast::max(1.0 - ((1.0 - _6284) / _6432), 0.0);
                                                                        }
                                                                        _9260 = (_9259 < 0.5) ? 0.0 : 1.0;
                                                                        break;
                                                                    }
                                                                    else
                                                                    {
                                                                        float _6440 = _6286 - 0.5;
                                                                        float _6441 = 2.0 * _6440;
                                                                        float _9258;
                                                                        if (_6441 == 1.0)
                                                                        {
                                                                            _9258 = _6441;
                                                                        }
                                                                        else
                                                                        {
                                                                            _9258 = fast::min(_6284 / fma(-2.0, _6440, 1.0), 1.0);
                                                                        }
                                                                        _9260 = (_9258 < 0.5) ? 0.0 : 1.0;
                                                                        break;
                                                                    }
                                                                } while(false);
                                                                _9273 = float3(_9254, _9257, _9260) * 1.0;
                                                                break;
                                                            }
                                                            else
                                                            {
                                                                if (_9022 == 11)
                                                                {
                                                                    _9273 = float3(fast::max(_5341.x, _1909.x), fast::max(_5341.y, _1909.y), fast::max(_5341.z, _1909.z)) * 1.0;
                                                                    break;
                                                                }
                                                                else
                                                                {
                                                                    if (_9022 == 12)
                                                                    {
                                                                        _9273 = fast::max((_5343 + _5341) - float3(1.0), float3(0.0)) * 1.0;
                                                                        break;
                                                                    }
                                                                    else
                                                                    {
                                                                        if (_9022 == 13)
                                                                        {
                                                                            _9273 = fast::min(_5343 + _5341, float3(1.0)) * 1.0;
                                                                            break;
                                                                        }
                                                                        else
                                                                        {
                                                                            if (_9022 == 14)
                                                                            {
                                                                                float _6542 = _1909.x;
                                                                                float _6544 = _5341.x;
                                                                                float _9249;
                                                                                if (_6544 < 0.5)
                                                                                {
                                                                                    _9249 = fast::max(fma(2.0, _6544, _6542) - 1.0, 0.0);
                                                                                }
                                                                                else
                                                                                {
                                                                                    _9249 = fast::min(fma(2.0, _6544 - 0.5, _6542), 1.0);
                                                                                }
                                                                                float _6547 = _1909.y;
                                                                                float _6549 = _5341.y;
                                                                                float _9250;
                                                                                if (_6549 < 0.5)
                                                                                {
                                                                                    _9250 = fast::max(fma(2.0, _6549, _6547) - 1.0, 0.0);
                                                                                }
                                                                                else
                                                                                {
                                                                                    _9250 = fast::min(fma(2.0, _6549 - 0.5, _6547), 1.0);
                                                                                }
                                                                                float _6552 = _1909.z;
                                                                                float _6554 = _5341.z;
                                                                                float _9251;
                                                                                if (_6554 < 0.5)
                                                                                {
                                                                                    _9251 = fast::max(fma(2.0, _6554, _6552) - 1.0, 0.0);
                                                                                }
                                                                                else
                                                                                {
                                                                                    _9251 = fast::min(fma(2.0, _6554 - 0.5, _6552), 1.0);
                                                                                }
                                                                                _9273 = float3(_9249, _9250, _9251) * 1.0;
                                                                                break;
                                                                            }
                                                                            else
                                                                            {
                                                                                if (_9022 == 15)
                                                                                {
                                                                                    _9273 = (_5343 * _5341) * 1.0;
                                                                                    break;
                                                                                }
                                                                                else
                                                                                {
                                                                                    if (_9022 == 16)
                                                                                    {
                                                                                        _9273 = (float3(1.0) - abs((float3(1.0) - _5343) - _5341)) * 1.0;
                                                                                        break;
                                                                                    }
                                                                                    else
                                                                                    {
                                                                                        if (_9022 == 17)
                                                                                        {
                                                                                            float _6684 = _1909.x;
                                                                                            float _6686 = _5341.x;
                                                                                            float _9246;
                                                                                            if (_6684 < 0.5)
                                                                                            {
                                                                                                _9246 = (2.0 * _6684) * _6686;
                                                                                            }
                                                                                            else
                                                                                            {
                                                                                                _9246 = fma((1.0 - _6684) * (-2.0), 1.0 - _6686, 1.0);
                                                                                            }
                                                                                            float _6689 = _1909.y;
                                                                                            float _6691 = _5341.y;
                                                                                            float _9247;
                                                                                            if (_6689 < 0.5)
                                                                                            {
                                                                                                _9247 = (2.0 * _6689) * _6691;
                                                                                            }
                                                                                            else
                                                                                            {
                                                                                                _9247 = fma((1.0 - _6689) * (-2.0), 1.0 - _6691, 1.0);
                                                                                            }
                                                                                            float _6694 = _1909.z;
                                                                                            float _6696 = _5341.z;
                                                                                            float _9248;
                                                                                            if (_6694 < 0.5)
                                                                                            {
                                                                                                _9248 = (2.0 * _6694) * _6696;
                                                                                            }
                                                                                            else
                                                                                            {
                                                                                                _9248 = fma((1.0 - _6694) * (-2.0), 1.0 - _6696, 1.0);
                                                                                            }
                                                                                            _9273 = float3(_9246, _9247, _9248) * 1.0;
                                                                                            break;
                                                                                        }
                                                                                        else
                                                                                        {
                                                                                            if (_9022 == 18)
                                                                                            {
                                                                                                _9273 = ((fast::min(_5343, _5341) - fast::max(_5343, _5341)) + float3(1.0)) * 1.0;
                                                                                                break;
                                                                                            }
                                                                                            else
                                                                                            {
                                                                                                if (_9022 == 19)
                                                                                                {
                                                                                                    float _6778 = _1909.x;
                                                                                                    float _6780 = _5341.x;
                                                                                                    float _9243;
                                                                                                    if (_6780 < 0.5)
                                                                                                    {
                                                                                                        _9243 = fast::min(2.0 * _6780, _6778);
                                                                                                    }
                                                                                                    else
                                                                                                    {
                                                                                                        _9243 = fast::max(2.0 * (_6780 - 0.5), _6778);
                                                                                                    }
                                                                                                    float _6783 = _1909.y;
                                                                                                    float _6785 = _5341.y;
                                                                                                    float _9244;
                                                                                                    if (_6785 < 0.5)
                                                                                                    {
                                                                                                        _9244 = fast::min(2.0 * _6785, _6783);
                                                                                                    }
                                                                                                    else
                                                                                                    {
                                                                                                        _9244 = fast::max(2.0 * (_6785 - 0.5), _6783);
                                                                                                    }
                                                                                                    float _6788 = _1909.z;
                                                                                                    float _6790 = _5341.z;
                                                                                                    float _9245;
                                                                                                    if (_6790 < 0.5)
                                                                                                    {
                                                                                                        _9245 = fast::min(2.0 * _6790, _6788);
                                                                                                    }
                                                                                                    else
                                                                                                    {
                                                                                                        _9245 = fast::max(2.0 * (_6790 - 0.5), _6788);
                                                                                                    }
                                                                                                    _9273 = float3(_9243, _9244, _9245) * 1.0;
                                                                                                    break;
                                                                                                }
                                                                                                else
                                                                                                {
                                                                                                    if (_9022 == 20)
                                                                                                    {
                                                                                                        float _6898 = _1909.x;
                                                                                                        float _6900 = _5341.x;
                                                                                                        float _9240;
                                                                                                        if (_6900 == 1.0)
                                                                                                        {
                                                                                                            _9240 = _6900;
                                                                                                        }
                                                                                                        else
                                                                                                        {
                                                                                                            _9240 = fast::min((_6898 * _6898) / (1.0 - _6900), 1.0);
                                                                                                        }
                                                                                                        float _6903 = _1909.y;
                                                                                                        float _6905 = _5341.y;
                                                                                                        float _9241;
                                                                                                        if (_6905 == 1.0)
                                                                                                        {
                                                                                                            _9241 = _6905;
                                                                                                        }
                                                                                                        else
                                                                                                        {
                                                                                                            _9241 = fast::min((_6903 * _6903) / (1.0 - _6905), 1.0);
                                                                                                        }
                                                                                                        float _6908 = _1909.z;
                                                                                                        float _6910 = _5341.z;
                                                                                                        float _9242;
                                                                                                        if (_6910 == 1.0)
                                                                                                        {
                                                                                                            _9242 = _6910;
                                                                                                        }
                                                                                                        else
                                                                                                        {
                                                                                                            _9242 = fast::min((_6908 * _6908) / (1.0 - _6910), 1.0);
                                                                                                        }
                                                                                                        _9273 = float3(_9240, _9241, _9242) * 1.0;
                                                                                                        break;
                                                                                                    }
                                                                                                    else
                                                                                                    {
                                                                                                        if (_9022 == 21)
                                                                                                        {
                                                                                                            _9273 = float3(fma(_1909.x - 1.0, 1.0 - _5341.x, 1.0), fma(_1909.y - 1.0, 1.0 - _5341.y, 1.0), fma(_1909.z - 1.0, 1.0 - _5341.z, 1.0)) * 1.0;
                                                                                                            break;
                                                                                                        }
                                                                                                        else
                                                                                                        {
                                                                                                            if (_9022 == 22)
                                                                                                            {
                                                                                                                float _7021 = _1909.x;
                                                                                                                float _7023 = _5341.x;
                                                                                                                float _9237;
                                                                                                                if (_7023 < 0.5)
                                                                                                                {
                                                                                                                    _9237 = fma(2.0 * _7021, _7023, (_7021 * _7021) * fma(-2.0, _7023, 1.0));
                                                                                                                }
                                                                                                                else
                                                                                                                {
                                                                                                                    _9237 = fma(sqrt(_7021), fma(2.0, _7023, -1.0), (2.0 * _7021) * (1.0 - _7023));
                                                                                                                }
                                                                                                                float _7026 = _1909.y;
                                                                                                                float _7028 = _5341.y;
                                                                                                                float _9238;
                                                                                                                if (_7028 < 0.5)
                                                                                                                {
                                                                                                                    _9238 = fma(2.0 * _7026, _7028, (_7026 * _7026) * fma(-2.0, _7028, 1.0));
                                                                                                                }
                                                                                                                else
                                                                                                                {
                                                                                                                    _9238 = fma(sqrt(_7026), fma(2.0, _7028, -1.0), (2.0 * _7026) * (1.0 - _7028));
                                                                                                                }
                                                                                                                float _7031 = _1909.z;
                                                                                                                float _7033 = _5341.z;
                                                                                                                float _9239;
                                                                                                                if (_7033 < 0.5)
                                                                                                                {
                                                                                                                    _9239 = fma(2.0 * _7031, _7033, (_7031 * _7031) * fma(-2.0, _7033, 1.0));
                                                                                                                }
                                                                                                                else
                                                                                                                {
                                                                                                                    _9239 = fma(sqrt(_7031), fma(2.0, _7033, -1.0), (2.0 * _7031) * (1.0 - _7033));
                                                                                                                }
                                                                                                                _9273 = float3(_9237, _9238, _9239) * 1.0;
                                                                                                                break;
                                                                                                            }
                                                                                                            else
                                                                                                            {
                                                                                                                if (_9022 == 23)
                                                                                                                {
                                                                                                                    _9273 = fast::max((_5343 + _5341) - float3(1.0), float3(0.0)) * 1.0;
                                                                                                                    break;
                                                                                                                }
                                                                                                                else
                                                                                                                {
                                                                                                                    if (_9022 == 24)
                                                                                                                    {
                                                                                                                        float _7151 = _1909.x;
                                                                                                                        float _7153 = _5341.x;
                                                                                                                        float _9230;
                                                                                                                        if (_7153 < 0.5)
                                                                                                                        {
                                                                                                                            float _7177 = 2.0 * _7153;
                                                                                                                            float _9229;
                                                                                                                            if (_7177 == 0.0)
                                                                                                                            {
                                                                                                                                _9229 = _7177;
                                                                                                                            }
                                                                                                                            else
                                                                                                                            {
                                                                                                                                _9229 = fast::max(1.0 - ((1.0 - _7151) / _7177), 0.0);
                                                                                                                            }
                                                                                                                            _9230 = _9229;
                                                                                                                        }
                                                                                                                        else
                                                                                                                        {
                                                                                                                            float _7182 = _7153 - 0.5;
                                                                                                                            float _7183 = 2.0 * _7182;
                                                                                                                            float _9228;
                                                                                                                            if (_7183 == 1.0)
                                                                                                                            {
                                                                                                                                _9228 = _7183;
                                                                                                                            }
                                                                                                                            else
                                                                                                                            {
                                                                                                                                _9228 = fast::min(_7151 / fma(-2.0, _7182, 1.0), 1.0);
                                                                                                                            }
                                                                                                                            _9230 = _9228;
                                                                                                                        }
                                                                                                                        float _7156 = _1909.y;
                                                                                                                        float _7158 = _5341.y;
                                                                                                                        float _9233;
                                                                                                                        if (_7158 < 0.5)
                                                                                                                        {
                                                                                                                            float _7230 = 2.0 * _7158;
                                                                                                                            float _9232;
                                                                                                                            if (_7230 == 0.0)
                                                                                                                            {
                                                                                                                                _9232 = _7230;
                                                                                                                            }
                                                                                                                            else
                                                                                                                            {
                                                                                                                                _9232 = fast::max(1.0 - ((1.0 - _7156) / _7230), 0.0);
                                                                                                                            }
                                                                                                                            _9233 = _9232;
                                                                                                                        }
                                                                                                                        else
                                                                                                                        {
                                                                                                                            float _7235 = _7158 - 0.5;
                                                                                                                            float _7236 = 2.0 * _7235;
                                                                                                                            float _9231;
                                                                                                                            if (_7236 == 1.0)
                                                                                                                            {
                                                                                                                                _9231 = _7236;
                                                                                                                            }
                                                                                                                            else
                                                                                                                            {
                                                                                                                                _9231 = fast::min(_7156 / fma(-2.0, _7235, 1.0), 1.0);
                                                                                                                            }
                                                                                                                            _9233 = _9231;
                                                                                                                        }
                                                                                                                        float _7161 = _1909.z;
                                                                                                                        float _7163 = _5341.z;
                                                                                                                        float _9236;
                                                                                                                        if (_7163 < 0.5)
                                                                                                                        {
                                                                                                                            float _7283 = 2.0 * _7163;
                                                                                                                            float _9235;
                                                                                                                            if (_7283 == 0.0)
                                                                                                                            {
                                                                                                                                _9235 = _7283;
                                                                                                                            }
                                                                                                                            else
                                                                                                                            {
                                                                                                                                _9235 = fast::max(1.0 - ((1.0 - _7161) / _7283), 0.0);
                                                                                                                            }
                                                                                                                            _9236 = _9235;
                                                                                                                        }
                                                                                                                        else
                                                                                                                        {
                                                                                                                            float _7288 = _7163 - 0.5;
                                                                                                                            float _7289 = 2.0 * _7288;
                                                                                                                            float _9234;
                                                                                                                            if (_7289 == 1.0)
                                                                                                                            {
                                                                                                                                _9234 = _7289;
                                                                                                                            }
                                                                                                                            else
                                                                                                                            {
                                                                                                                                _9234 = fast::min(_7161 / fma(-2.0, _7288, 1.0), 1.0);
                                                                                                                            }
                                                                                                                            _9236 = _9234;
                                                                                                                        }
                                                                                                                        _9273 = float3(_9230, _9233, _9236) * 1.0;
                                                                                                                        break;
                                                                                                                    }
                                                                                                                    else
                                                                                                                    {
                                                                                                                        if (_9022 == 25)
                                                                                                                        {
                                                                                                                            float _7354 = _5341.x;
                                                                                                                            float _7356 = _5341.y;
                                                                                                                            float _7359 = _5341.z;
                                                                                                                            float _7360 = fast::min(fast::min(_7354, _7356), _7359);
                                                                                                                            float _7368 = fast::max(fast::max(_7354, _7356), _7359);
                                                                                                                            float _7371 = _7368 - _7360;
                                                                                                                            float _7374 = _7368 + _7360;
                                                                                                                            float _7375 = _7374 * 0.5;
                                                                                                                            float3 _8819 = _9029;
                                                                                                                            _8819.z = _7375;
                                                                                                                            bool _7378 = _7371 == 0.0;
                                                                                                                            float3 _9138;
                                                                                                                            if (_7378)
                                                                                                                            {
                                                                                                                                _9138 = float3(0.0, 0.0, _7375);
                                                                                                                            }
                                                                                                                            else
                                                                                                                            {
                                                                                                                                float3 _9134;
                                                                                                                                if (_7375 < 0.5)
                                                                                                                                {
                                                                                                                                    float3 _8826 = _8819;
                                                                                                                                    _8826.y = _7371 / _7374;
                                                                                                                                    _9134 = _8826;
                                                                                                                                }
                                                                                                                                else
                                                                                                                                {
                                                                                                                                    float3 _8828 = _8819;
                                                                                                                                    _8828.y = _7371 / ((2.0 - _7368) - _7360);
                                                                                                                                    _9134 = _8828;
                                                                                                                                }
                                                                                                                                float _7408 = _7371 * 0.5;
                                                                                                                                float _7411 = fma(_7368 - _7354, 0.16666667163372039794921875, _7408) / _7371;
                                                                                                                                float _7421 = fma(_7368 - _7356, 0.16666667163372039794921875, _7408) / _7371;
                                                                                                                                float _7431 = fma(_7368 - _7359, 0.16666667163372039794921875, _7408) / _7371;
                                                                                                                                float3 _9135;
                                                                                                                                if (_7354 == _7368)
                                                                                                                                {
                                                                                                                                    float3 _8834 = _9134;
                                                                                                                                    _8834.x = _7431 - _7421;
                                                                                                                                    _9135 = _8834;
                                                                                                                                }
                                                                                                                                else
                                                                                                                                {
                                                                                                                                    float3 _9136;
                                                                                                                                    if (_7356 == _7368)
                                                                                                                                    {
                                                                                                                                        float3 _8837 = _9134;
                                                                                                                                        _8837.x = (0.3333333432674407958984375 + _7411) - _7431;
                                                                                                                                        _9136 = _8837;
                                                                                                                                    }
                                                                                                                                    else
                                                                                                                                    {
                                                                                                                                        float3 _9137;
                                                                                                                                        if (_7359 == _7368)
                                                                                                                                        {
                                                                                                                                            float3 _8840 = _9134;
                                                                                                                                            _8840.x = (0.666666686534881591796875 + _7421) - _7411;
                                                                                                                                            _9137 = _8840;
                                                                                                                                        }
                                                                                                                                        else
                                                                                                                                        {
                                                                                                                                            _9137 = _9134;
                                                                                                                                        }
                                                                                                                                        _9136 = _9137;
                                                                                                                                    }
                                                                                                                                    _9135 = _9136;
                                                                                                                                }
                                                                                                                                float3 _9139;
                                                                                                                                if (_9135.x < 0.0)
                                                                                                                                {
                                                                                                                                    float3 _8844 = _9135;
                                                                                                                                    _8844.x = _9135.x + 1.0;
                                                                                                                                    _9139 = _8844;
                                                                                                                                }
                                                                                                                                else
                                                                                                                                {
                                                                                                                                    float3 _9140;
                                                                                                                                    if (_9135.x > 1.0)
                                                                                                                                    {
                                                                                                                                        float3 _8848 = _9135;
                                                                                                                                        _8848.x = _9135.x - 1.0;
                                                                                                                                        _9140 = _8848;
                                                                                                                                    }
                                                                                                                                    else
                                                                                                                                    {
                                                                                                                                        _9140 = _9135;
                                                                                                                                    }
                                                                                                                                    _9139 = _9140;
                                                                                                                                }
                                                                                                                                _9138 = _9139;
                                                                                                                            }
                                                                                                                            float3 _9160;
                                                                                                                            if (_7378)
                                                                                                                            {
                                                                                                                                _9160 = float3(0.0, 0.0, _7375);
                                                                                                                            }
                                                                                                                            else
                                                                                                                            {
                                                                                                                                _9160 = _8819;
                                                                                                                            }
                                                                                                                            float3 _9227;
                                                                                                                            if (_9138.y == 0.0)
                                                                                                                            {
                                                                                                                                _9227 = float3(_9160.z);
                                                                                                                            }
                                                                                                                            else
                                                                                                                            {
                                                                                                                                float _9163;
                                                                                                                                if (_9160.z < 0.5)
                                                                                                                                {
                                                                                                                                    _9163 = _9160.z * (1.0 + _9138.y);
                                                                                                                                }
                                                                                                                                else
                                                                                                                                {
                                                                                                                                    _9163 = fma(-_9138.y, _9160.z, _9160.z + _9138.y);
                                                                                                                                }
                                                                                                                                float _7679 = fma(2.0, _9160.z, -_9163);
                                                                                                                                float _7682 = _9138.x + 0.3333333432674407958984375;
                                                                                                                                float _9164;
                                                                                                                                if (_7682 < 0.0)
                                                                                                                                {
                                                                                                                                    _9164 = _9138.x + 1.33333337306976318359375;
                                                                                                                                }
                                                                                                                                else
                                                                                                                                {
                                                                                                                                    float _9165;
                                                                                                                                    if (_7682 > 1.0)
                                                                                                                                    {
                                                                                                                                        _9165 = _9138.x + (-0.66666662693023681640625);
                                                                                                                                    }
                                                                                                                                    else
                                                                                                                                    {
                                                                                                                                        _9165 = _7682;
                                                                                                                                    }
                                                                                                                                    _9164 = _9165;
                                                                                                                                }
                                                                                                                                float _9166;
                                                                                                                                if ((6.0 * _9164) < 1.0)
                                                                                                                                {
                                                                                                                                    _9166 = fma((_9163 - _7679) * 6.0, _9164, _7679);
                                                                                                                                }
                                                                                                                                else
                                                                                                                                {
                                                                                                                                    float _9167;
                                                                                                                                    if ((2.0 * _9164) < 1.0)
                                                                                                                                    {
                                                                                                                                        _9167 = _9163;
                                                                                                                                    }
                                                                                                                                    else
                                                                                                                                    {
                                                                                                                                        float _9168;
                                                                                                                                        if ((3.0 * _9164) < 2.0)
                                                                                                                                        {
                                                                                                                                            _9168 = fma((_9163 - _7679) * (0.666666686534881591796875 - _9164), 6.0, _7679);
                                                                                                                                        }
                                                                                                                                        else
                                                                                                                                        {
                                                                                                                                            _9168 = _7679;
                                                                                                                                        }
                                                                                                                                        _9167 = _9168;
                                                                                                                                    }
                                                                                                                                    _9166 = _9167;
                                                                                                                                }
                                                                                                                                float _9202;
                                                                                                                                if (_9138.x < 0.0)
                                                                                                                                {
                                                                                                                                    _9202 = _9138.x + 1.0;
                                                                                                                                }
                                                                                                                                else
                                                                                                                                {
                                                                                                                                    float _9203;
                                                                                                                                    if (_9138.x > 1.0)
                                                                                                                                    {
                                                                                                                                        _9203 = _9138.x - 1.0;
                                                                                                                                    }
                                                                                                                                    else
                                                                                                                                    {
                                                                                                                                        _9203 = _9138.x;
                                                                                                                                    }
                                                                                                                                    _9202 = _9203;
                                                                                                                                }
                                                                                                                                float _9204;
                                                                                                                                if ((6.0 * _9202) < 1.0)
                                                                                                                                {
                                                                                                                                    _9204 = fma((_9163 - _7679) * 6.0, _9202, _7679);
                                                                                                                                }
                                                                                                                                else
                                                                                                                                {
                                                                                                                                    float _9205;
                                                                                                                                    if ((2.0 * _9202) < 1.0)
                                                                                                                                    {
                                                                                                                                        _9205 = _9163;
                                                                                                                                    }
                                                                                                                                    else
                                                                                                                                    {
                                                                                                                                        float _9206;
                                                                                                                                        if ((3.0 * _9202) < 2.0)
                                                                                                                                        {
                                                                                                                                            _9206 = fma((_9163 - _7679) * (0.666666686534881591796875 - _9202), 6.0, _7679);
                                                                                                                                        }
                                                                                                                                        else
                                                                                                                                        {
                                                                                                                                            _9206 = _7679;
                                                                                                                                        }
                                                                                                                                        _9205 = _9206;
                                                                                                                                    }
                                                                                                                                    _9204 = _9205;
                                                                                                                                }
                                                                                                                                float _7695 = _9138.x - 0.3333333432674407958984375;
                                                                                                                                float _9217;
                                                                                                                                if (_7695 < 0.0)
                                                                                                                                {
                                                                                                                                    _9217 = _9138.x + 0.66666662693023681640625;
                                                                                                                                }
                                                                                                                                else
                                                                                                                                {
                                                                                                                                    float _9218;
                                                                                                                                    if (_7695 > 1.0)
                                                                                                                                    {
                                                                                                                                        _9218 = _9138.x - 1.33333337306976318359375;
                                                                                                                                    }
                                                                                                                                    else
                                                                                                                                    {
                                                                                                                                        _9218 = _7695;
                                                                                                                                    }
                                                                                                                                    _9217 = _9218;
                                                                                                                                }
                                                                                                                                float _9219;
                                                                                                                                if ((6.0 * _9217) < 1.0)
                                                                                                                                {
                                                                                                                                    _9219 = fma((_9163 - _7679) * 6.0, _9217, _7679);
                                                                                                                                }
                                                                                                                                else
                                                                                                                                {
                                                                                                                                    float _9220;
                                                                                                                                    if ((2.0 * _9217) < 1.0)
                                                                                                                                    {
                                                                                                                                        _9220 = _9163;
                                                                                                                                    }
                                                                                                                                    else
                                                                                                                                    {
                                                                                                                                        float _9221;
                                                                                                                                        if ((3.0 * _9217) < 2.0)
                                                                                                                                        {
                                                                                                                                            _9221 = fma((_9163 - _7679) * (0.666666686534881591796875 - _9217), 6.0, _7679);
                                                                                                                                        }
                                                                                                                                        else
                                                                                                                                        {
                                                                                                                                            _9221 = _7679;
                                                                                                                                        }
                                                                                                                                        _9220 = _9221;
                                                                                                                                    }
                                                                                                                                    _9219 = _9220;
                                                                                                                                }
                                                                                                                                _9227 = float3(_9166, _9204, _9219);
                                                                                                                            }
                                                                                                                            _9273 = _9227;
                                                                                                                            break;
                                                                                                                        }
                                                                                                                        else
                                                                                                                        {
                                                                                                                            if (_9022 == 26)
                                                                                                                            {
                                                                                                                                float _7891 = _5341.x;
                                                                                                                                float _7893 = _5341.y;
                                                                                                                                float _7896 = _5341.z;
                                                                                                                                float _7897 = fast::min(fast::min(_7891, _7893), _7896);
                                                                                                                                float _7905 = fast::max(fast::max(_7891, _7893), _7896);
                                                                                                                                float _7908 = _7905 - _7897;
                                                                                                                                float _7911 = _7905 + _7897;
                                                                                                                                float _7912 = _7911 * 0.5;
                                                                                                                                float3 _8915 = _9029;
                                                                                                                                _8915.z = _7912;
                                                                                                                                bool _7915 = _7908 == 0.0;
                                                                                                                                float3 _9036;
                                                                                                                                if (_7915)
                                                                                                                                {
                                                                                                                                    _9036 = float3(0.0, 0.0, _7912);
                                                                                                                                }
                                                                                                                                else
                                                                                                                                {
                                                                                                                                    float3 _9032;
                                                                                                                                    if (_7912 < 0.5)
                                                                                                                                    {
                                                                                                                                        float3 _8922 = _8915;
                                                                                                                                        _8922.y = _7908 / _7911;
                                                                                                                                        _9032 = _8922;
                                                                                                                                    }
                                                                                                                                    else
                                                                                                                                    {
                                                                                                                                        float3 _8924 = _8915;
                                                                                                                                        _8924.y = _7908 / ((2.0 - _7905) - _7897);
                                                                                                                                        _9032 = _8924;
                                                                                                                                    }
                                                                                                                                    _9036 = _9032;
                                                                                                                                }
                                                                                                                                float3 _9058;
                                                                                                                                if (_7915)
                                                                                                                                {
                                                                                                                                    _9058 = float3(0.0, 0.0, _7912);
                                                                                                                                }
                                                                                                                                else
                                                                                                                                {
                                                                                                                                    float _8088 = _7908 * 0.5;
                                                                                                                                    float _8091 = fma(_7905 - _7891, 0.16666667163372039794921875, _8088) / _7908;
                                                                                                                                    float _8101 = fma(_7905 - _7893, 0.16666667163372039794921875, _8088) / _7908;
                                                                                                                                    float _8111 = fma(_7905 - _7896, 0.16666667163372039794921875, _8088) / _7908;
                                                                                                                                    float3 _9055;
                                                                                                                                    if (_7891 == _7905)
                                                                                                                                    {
                                                                                                                                        float3 _8967 = _10064;
                                                                                                                                        _8967.x = _8111 - _8101;
                                                                                                                                        _9055 = _8967;
                                                                                                                                    }
                                                                                                                                    else
                                                                                                                                    {
                                                                                                                                        float3 _9056;
                                                                                                                                        if (_7893 == _7905)
                                                                                                                                        {
                                                                                                                                            float3 _8970 = _10064;
                                                                                                                                            _8970.x = (0.3333333432674407958984375 + _8091) - _8111;
                                                                                                                                            _9056 = _8970;
                                                                                                                                        }
                                                                                                                                        else
                                                                                                                                        {
                                                                                                                                            float3 _9057;
                                                                                                                                            if (_7896 == _7905)
                                                                                                                                            {
                                                                                                                                                float3 _8973 = _10064;
                                                                                                                                                _8973.x = (0.666666686534881591796875 + _8101) - _8091;
                                                                                                                                                _9057 = _8973;
                                                                                                                                            }
                                                                                                                                            else
                                                                                                                                            {
                                                                                                                                                _9057 = _8915;
                                                                                                                                            }
                                                                                                                                            _9056 = _9057;
                                                                                                                                        }
                                                                                                                                        _9055 = _9056;
                                                                                                                                    }
                                                                                                                                    float3 _9059;
                                                                                                                                    if (_9055.x < 0.0)
                                                                                                                                    {
                                                                                                                                        float3 _8977 = _10064;
                                                                                                                                        _8977.x = _9055.x + 1.0;
                                                                                                                                        _9059 = _8977;
                                                                                                                                    }
                                                                                                                                    else
                                                                                                                                    {
                                                                                                                                        float3 _9060;
                                                                                                                                        if (_9055.x > 1.0)
                                                                                                                                        {
                                                                                                                                            float3 _8981 = _10064;
                                                                                                                                            _8981.x = _9055.x - 1.0;
                                                                                                                                            _9060 = _8981;
                                                                                                                                        }
                                                                                                                                        else
                                                                                                                                        {
                                                                                                                                            _9060 = _9055;
                                                                                                                                        }
                                                                                                                                        _9059 = _9060;
                                                                                                                                    }
                                                                                                                                    _9058 = _9059;
                                                                                                                                }
                                                                                                                                float3 _9125;
                                                                                                                                if (_9036.y == 0.0)
                                                                                                                                {
                                                                                                                                    _9125 = float3(_9036.z);
                                                                                                                                }
                                                                                                                                else
                                                                                                                                {
                                                                                                                                    float _9061;
                                                                                                                                    if (_9036.z < 0.5)
                                                                                                                                    {
                                                                                                                                        _9061 = _9036.z * (1.0 + _9036.y);
                                                                                                                                    }
                                                                                                                                    else
                                                                                                                                    {
                                                                                                                                        _9061 = fma(-_9036.y, _9036.z, _9036.z + _9036.y);
                                                                                                                                    }
                                                                                                                                    float _8216 = fma(2.0, _9036.z, -_9061);
                                                                                                                                    float _8219 = _9058.x + 0.3333333432674407958984375;
                                                                                                                                    float _9062;
                                                                                                                                    if (_8219 < 0.0)
                                                                                                                                    {
                                                                                                                                        _9062 = _9058.x + 1.33333337306976318359375;
                                                                                                                                    }
                                                                                                                                    else
                                                                                                                                    {
                                                                                                                                        float _9063;
                                                                                                                                        if (_8219 > 1.0)
                                                                                                                                        {
                                                                                                                                            _9063 = _9058.x + (-0.66666662693023681640625);
                                                                                                                                        }
                                                                                                                                        else
                                                                                                                                        {
                                                                                                                                            _9063 = _8219;
                                                                                                                                        }
                                                                                                                                        _9062 = _9063;
                                                                                                                                    }
                                                                                                                                    float _9064;
                                                                                                                                    if ((6.0 * _9062) < 1.0)
                                                                                                                                    {
                                                                                                                                        _9064 = fma((_9061 - _8216) * 6.0, _9062, _8216);
                                                                                                                                    }
                                                                                                                                    else
                                                                                                                                    {
                                                                                                                                        float _9065;
                                                                                                                                        if ((2.0 * _9062) < 1.0)
                                                                                                                                        {
                                                                                                                                            _9065 = _9061;
                                                                                                                                        }
                                                                                                                                        else
                                                                                                                                        {
                                                                                                                                            float _9066;
                                                                                                                                            if ((3.0 * _9062) < 2.0)
                                                                                                                                            {
                                                                                                                                                _9066 = fma((_9061 - _8216) * (0.666666686534881591796875 - _9062), 6.0, _8216);
                                                                                                                                            }
                                                                                                                                            else
                                                                                                                                            {
                                                                                                                                                _9066 = _8216;
                                                                                                                                            }
                                                                                                                                            _9065 = _9066;
                                                                                                                                        }
                                                                                                                                        _9064 = _9065;
                                                                                                                                    }
                                                                                                                                    float _9100;
                                                                                                                                    if (_9058.x < 0.0)
                                                                                                                                    {
                                                                                                                                        _9100 = _9058.x + 1.0;
                                                                                                                                    }
                                                                                                                                    else
                                                                                                                                    {
                                                                                                                                        float _9101;
                                                                                                                                        if (_9058.x > 1.0)
                                                                                                                                        {
                                                                                                                                            _9101 = _9058.x - 1.0;
                                                                                                                                        }
                                                                                                                                        else
                                                                                                                                        {
                                                                                                                                            _9101 = _9058.x;
                                                                                                                                        }
                                                                                                                                        _9100 = _9101;
                                                                                                                                    }
                                                                                                                                    float _9102;
                                                                                                                                    if ((6.0 * _9100) < 1.0)
                                                                                                                                    {
                                                                                                                                        _9102 = fma((_9061 - _8216) * 6.0, _9100, _8216);
                                                                                                                                    }
                                                                                                                                    else
                                                                                                                                    {
                                                                                                                                        float _9103;
                                                                                                                                        if ((2.0 * _9100) < 1.0)
                                                                                                                                        {
                                                                                                                                            _9103 = _9061;
                                                                                                                                        }
                                                                                                                                        else
                                                                                                                                        {
                                                                                                                                            float _9104;
                                                                                                                                            if ((3.0 * _9100) < 2.0)
                                                                                                                                            {
                                                                                                                                                _9104 = fma((_9061 - _8216) * (0.666666686534881591796875 - _9100), 6.0, _8216);
                                                                                                                                            }
                                                                                                                                            else
                                                                                                                                            {
                                                                                                                                                _9104 = _8216;
                                                                                                                                            }
                                                                                                                                            _9103 = _9104;
                                                                                                                                        }
                                                                                                                                        _9102 = _9103;
                                                                                                                                    }
                                                                                                                                    float _8232 = _9058.x - 0.3333333432674407958984375;
                                                                                                                                    float _9115;
                                                                                                                                    if (_8232 < 0.0)
                                                                                                                                    {
                                                                                                                                        _9115 = _9058.x + 0.66666662693023681640625;
                                                                                                                                    }
                                                                                                                                    else
                                                                                                                                    {
                                                                                                                                        float _9116;
                                                                                                                                        if (_8232 > 1.0)
                                                                                                                                        {
                                                                                                                                            _9116 = _9058.x - 1.33333337306976318359375;
                                                                                                                                        }
                                                                                                                                        else
                                                                                                                                        {
                                                                                                                                            _9116 = _8232;
                                                                                                                                        }
                                                                                                                                        _9115 = _9116;
                                                                                                                                    }
                                                                                                                                    float _9117;
                                                                                                                                    if ((6.0 * _9115) < 1.0)
                                                                                                                                    {
                                                                                                                                        _9117 = fma((_9061 - _8216) * 6.0, _9115, _8216);
                                                                                                                                    }
                                                                                                                                    else
                                                                                                                                    {
                                                                                                                                        float _9118;
                                                                                                                                        if ((2.0 * _9115) < 1.0)
                                                                                                                                        {
                                                                                                                                            _9118 = _9061;
                                                                                                                                        }
                                                                                                                                        else
                                                                                                                                        {
                                                                                                                                            float _9119;
                                                                                                                                            if ((3.0 * _9115) < 2.0)
                                                                                                                                            {
                                                                                                                                                _9119 = fma((_9061 - _8216) * (0.666666686534881591796875 - _9115), 6.0, _8216);
                                                                                                                                            }
                                                                                                                                            else
                                                                                                                                            {
                                                                                                                                                _9119 = _8216;
                                                                                                                                            }
                                                                                                                                            _9118 = _9119;
                                                                                                                                        }
                                                                                                                                        _9117 = _9118;
                                                                                                                                    }
                                                                                                                                    _9125 = float3(_9064, _9102, _9117);
                                                                                                                                }
                                                                                                                                _9273 = _9125;
                                                                                                                                break;
                                                                                                                            }
                                                                                                                            else
                                                                                                                            {
                                                                                                                                _9273 = _5343;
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
                    }
                } while(false);
                _9494 = float4((_5343 * (1.0 - _5336)) + (_9273 * _5336), 1.0);
                break;
            } while(false);
            _9969 = _9494;
        }
        _9968 = _9969;
    }
    else
    {
        _9968 = select(_1909, _1904, bool4(buffer.progress < 0.0));
    }
    out.gl_FragColor = float4(_9968.xyz, 1.0);
    return out;
}

