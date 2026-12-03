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
    float2 CurrOffset;
    float2 CurrAnchor;
    float2 CurrScale;
    float PrevRotate;
    float2 PrevOffset;
    float2 PrevAnchor;
    float2 PrevScale;
    float vIntensity;
    float minSamples;
    float maxSamples;
    float vCenter;
    float curveOffset;
    float2 uTileMaskRect;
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
    float _315 = fast::max(buffer.maxSamples, fast::max(buffer.minSamples, 2.0));
    float4 _927;
    _927 = float4(0.0);
    float4 _449;
    for (float _889 = 0.0; _889 < 256.0; _927 = _449, _889 += 1.0)
    {
        if (_889 >= _315)
        {
            break;
        }
        float _351 = fma(buffer.vIntensity, (_889 / (_315 - 1.0)) - 1.0, -buffer.vCenter);
        float2 _925;
        if (buffer.curveOffset < 0.5)
        {
            _925 = buffer.CurrOffset + ((buffer.PrevOffset - buffer.CurrOffset) * _351);
        }
        else
        {
            float _590 = _351 + 2.0;
            float _591 = _590 * 4.0;
            float2 _908;
            if (_591 < 0.0)
            {
                float2 _906;
                int _905 = 0;
                for (;;)
                {
                    if (_905 < 17)
                    {
                        if (1 == _905)
                        {
                            _906 = buffer.offsetPoints[_905];
                            break;
                        }
                        _905++;
                        continue;
                    }
                    else
                    {
                        _906 = buffer.offsetPoints[16];
                        break;
                    }
                }
                _908 = buffer.offsetPoints[0] - ((buffer.offsetPoints[0] - _906) * _591);
            }
            else
            {
                float2 _909;
                if (_591 >= 16.0)
                {
                    float2 _897;
                    int _896 = 0;
                    for (;;)
                    {
                        if (_896 < 17)
                        {
                            if (16 == _896)
                            {
                                _897 = buffer.offsetPoints[_896];
                                break;
                            }
                            _896++;
                            continue;
                        }
                        else
                        {
                            _897 = buffer.offsetPoints[16];
                            break;
                        }
                    }
                    float2 _900;
                    int _899 = 0;
                    for (;;)
                    {
                        if (_899 < 17)
                        {
                            if (15 == _899)
                            {
                                _900 = buffer.offsetPoints[_899];
                                break;
                            }
                            _899++;
                            continue;
                        }
                        else
                        {
                            _900 = buffer.offsetPoints[16];
                            break;
                        }
                    }
                    _909 = _897 + ((_897 - _900) * fma(_590, 4.0, -16.0));
                }
                else
                {
                    float _620 = floor(_591);
                    int _624 = int(_620);
                    float2 _891;
                    int _890 = 0;
                    for (;;)
                    {
                        if (_890 < 17)
                        {
                            if (_624 == _890)
                            {
                                _891 = buffer.offsetPoints[_890];
                                break;
                            }
                            _890++;
                            continue;
                        }
                        else
                        {
                            _891 = buffer.offsetPoints[16];
                            break;
                        }
                    }
                    int _628 = int(_620 + 1.0);
                    float2 _894;
                    int _893 = 0;
                    for (;;)
                    {
                        if (_893 < 17)
                        {
                            if (_628 == _893)
                            {
                                _894 = buffer.offsetPoints[_893];
                                break;
                            }
                            _893++;
                            continue;
                        }
                        else
                        {
                            _894 = buffer.offsetPoints[16];
                            break;
                        }
                    }
                    _909 = mix(_891, _894, float2(fract(_591)));
                }
                _908 = _909;
            }
            _925 = _908;
        }
        float _421 = fma(buffer.PrevRotate - buffer.CurrRotate, _351, buffer.CurrRotate) * 0.01745329238474369049072265625;
        float2 _792 = (in.uv0 - _925) - float2(0.5);
        float2 _883 = _792;
        _883.y = _792.y * (buffer.u_ScreenParams.y / buffer.u_ScreenParams.x);
        float _803 = sin(_421);
        float _805 = cos(_421);
        float2 _816 = float2x2(float2(_805, _803), float2(-_803, _805)) * _883;
        float2 _886 = _816;
        _886.y = _816.y * (buffer.u_ScreenParams.x / buffer.u_ScreenParams.y);
        float2 _836 = fma(_886, float2(1.0) / (buffer.CurrScale + ((buffer.PrevScale - buffer.CurrScale) * _351)), float2(0.5)) + (buffer.CurrAnchor + ((buffer.PrevAnchor - buffer.CurrAnchor) * _351));
        float2 _856 = buffer.uTileMaskRect * 0.5;
        float2 _875 = step(float2(0.5) - _856, _836) * step(_836, float2(0.5) + _856);
        _449 = _927 + (inputImageTexture.sample(inputImageTextureSmplr, abs(mod(_836 + float2(1.0), float2(2.0)) - float2(1.0))) * (_875.x * _875.y));
    }
    out.gl_FragColor = _927 / float4(_315);
    return out;
}

