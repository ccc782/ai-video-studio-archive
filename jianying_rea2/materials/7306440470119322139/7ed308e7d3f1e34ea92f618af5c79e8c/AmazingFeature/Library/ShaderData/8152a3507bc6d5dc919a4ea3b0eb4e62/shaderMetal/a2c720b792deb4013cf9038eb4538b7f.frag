#pragma clang diagnostic ignored "-Wmissing-prototypes"
#pragma clang diagnostic ignored "-Wmissing-braces"

#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

template<typename T, size_t Num>
struct spvUnsafeArray
{
    T elements[Num ? Num : 1];
    
    thread T& operator [] (size_t pos) thread
    {
        return elements[pos];
    }
    constexpr const thread T& operator [] (size_t pos) const thread
    {
        return elements[pos];
    }
    
    device T& operator [] (size_t pos) device
    {
        return elements[pos];
    }
    constexpr const device T& operator [] (size_t pos) const device
    {
        return elements[pos];
    }
    
    constexpr const constant T& operator [] (size_t pos) const constant
    {
        return elements[pos];
    }
    
    threadgroup T& operator [] (size_t pos) threadgroup
    {
        return elements[pos];
    }
    constexpr const threadgroup T& operator [] (size_t pos) const threadgroup
    {
        return elements[pos];
    }
};

// Implementation of the GLSL mod() function, which is slightly different than Metal fmod()
template<typename Tx, typename Ty>
inline Tx mod(Tx x, Ty y)
{
    return x - y * floor(x / y);
}

struct buffer_t
{
    float4 u_ScreenParams;
    spvUnsafeArray<float2, 17> offsetPoints;
    float CurrRotate;
    float2 CurrPosition;
    float2 CurrAnchor;
    float2 CurrScale;
    float PrevRotate;
    float2 PrevPosition;
    float2 PrevAnchor;
    float2 PrevScale;
    float vIntensity;
    float maxSamples;
    float vCenter;
    float curveOffset;
    float mirrorEdge;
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
    float _270 = fast::max(buffer.maxSamples, 2.0);
    float4 _860;
    _860 = float4(0.0);
    float4 _877;
    for (float _822 = 0.0; _822 < 256.0; _860 = _877, _822 += 1.0)
    {
        if (_822 >= _270)
        {
            break;
        }
        float _304 = fma(buffer.vIntensity, (_822 / (_270 - 1.0)) - 1.0, -buffer.vCenter);
        float2 _858;
        if (buffer.curveOffset < 0.5)
        {
            _858 = buffer.CurrPosition + ((buffer.PrevPosition - buffer.CurrPosition) * _304);
        }
        else
        {
            float _558 = _304 + 2.0;
            float _559 = _558 * 4.0;
            float2 _841;
            if (_559 < 0.0)
            {
                float2 _839;
                int _838 = 0;
                for (;;)
                {
                    if (_838 < 17)
                    {
                        if (1 == _838)
                        {
                            _839 = buffer.offsetPoints[_838];
                            break;
                        }
                        _838++;
                        continue;
                    }
                    else
                    {
                        _839 = buffer.offsetPoints[16];
                        break;
                    }
                }
                _841 = buffer.offsetPoints[0] - ((buffer.offsetPoints[0] - _839) * _559);
            }
            else
            {
                float2 _842;
                if (_559 >= 16.0)
                {
                    float2 _830;
                    int _829 = 0;
                    for (;;)
                    {
                        if (_829 < 17)
                        {
                            if (16 == _829)
                            {
                                _830 = buffer.offsetPoints[_829];
                                break;
                            }
                            _829++;
                            continue;
                        }
                        else
                        {
                            _830 = buffer.offsetPoints[16];
                            break;
                        }
                    }
                    float2 _833;
                    int _832 = 0;
                    for (;;)
                    {
                        if (_832 < 17)
                        {
                            if (15 == _832)
                            {
                                _833 = buffer.offsetPoints[_832];
                                break;
                            }
                            _832++;
                            continue;
                        }
                        else
                        {
                            _833 = buffer.offsetPoints[16];
                            break;
                        }
                    }
                    _842 = _830 + ((_830 - _833) * fma(_558, 4.0, -16.0));
                }
                else
                {
                    float _588 = floor(_559);
                    int _592 = int(_588);
                    float2 _824;
                    int _823 = 0;
                    for (;;)
                    {
                        if (_823 < 17)
                        {
                            if (_592 == _823)
                            {
                                _824 = buffer.offsetPoints[_823];
                                break;
                            }
                            _823++;
                            continue;
                        }
                        else
                        {
                            _824 = buffer.offsetPoints[16];
                            break;
                        }
                    }
                    int _596 = int(_588 + 1.0);
                    float2 _827;
                    int _826 = 0;
                    for (;;)
                    {
                        if (_826 < 17)
                        {
                            if (_596 == _826)
                            {
                                _827 = buffer.offsetPoints[_826];
                                break;
                            }
                            _826++;
                            continue;
                        }
                        else
                        {
                            _827 = buffer.offsetPoints[16];
                            break;
                        }
                    }
                    _842 = mix(_824, _827, float2(fract(_559)));
                }
                _841 = _842;
            }
            _858 = _841;
        }
        float _374 = fma(buffer.PrevRotate - buffer.CurrRotate, _304, buffer.CurrRotate) * 0.01745329238474369049072265625;
        float2 _760 = (in.uv0 - _858) - float2(0.5);
        float2 _818 = _760;
        _818.y = _760.y * (buffer.u_ScreenParams.y / buffer.u_ScreenParams.x);
        float _771 = sin(_374);
        float _773 = cos(_374);
        float2 _784 = float2x2(float2(_773, _771), float2(-_771, _773)) * _818;
        float2 _821 = _784;
        _821.y = _784.y * (buffer.u_ScreenParams.x / buffer.u_ScreenParams.y);
        float2 _804 = fma(_821, float2(1.0) / (buffer.CurrScale + ((buffer.PrevScale - buffer.CurrScale) * _304)), float2(0.5)) + (buffer.CurrAnchor + ((buffer.PrevAnchor - buffer.CurrAnchor) * _304));
        float _387 = step(buffer.mirrorEdge, 0.5);
        float2 _397 = (_804 * _387) + (abs(mod(_804 - float2(1.0), float2(2.0)) - float2(1.0)) * (1.0 - _387));
        if (all(fast::clamp(_397, float2(0.0), float2(1.0)) == _397))
        {
            _877 = _860 + inputImageTexture.sample(inputImageTextureSmplr, _397);
        }
        else
        {
            _877 = _860;
        }
    }
    out.gl_FragColor = _860 / float4(_270);
    return out;
}

