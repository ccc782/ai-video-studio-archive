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
    spvUnsafeArray<float, 6> u_rotationFloatVector;
    spvUnsafeArray<float2, 6> u_positionVec2Vector;
    spvUnsafeArray<float2, 6> u_pivotVec2Vector;
    spvUnsafeArray<float2, 6> u_scaleVec2Vector;
    float minSamples;
    float maxSamples;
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
    float _221 = buffer.u_rotationFloatVector[0] * 0.01745329238474369049072265625;
    float2 _443 = (in.uv0 - buffer.u_positionVec2Vector[0]) - float2(0.5);
    float _448 = buffer.u_ScreenParams.y / buffer.u_ScreenParams.x;
    float2 _866 = _443;
    _866.y = _443.y * _448;
    float _454 = sin(_221);
    float _456 = cos(_221);
    float2 _467 = float2x2(float2(_456, _454), float2(-_454, _456)) * _866;
    float _472 = buffer.u_ScreenParams.x / buffer.u_ScreenParams.y;
    float2 _869 = _467;
    _869.y = _467.y * _472;
    float2 _487 = fma(_869, float2(1.0) / buffer.u_scaleVec2Vector[0], float2(0.5)) + buffer.u_pivotVec2Vector[0];
    float _246 = buffer.u_rotationFloatVector[1] * 0.01745329238474369049072265625;
    float2 _499 = (in.uv0 - buffer.u_positionVec2Vector[1]) - float2(0.5);
    float2 _872 = _499;
    _872.y = _499.y * _448;
    float _510 = sin(_246);
    float _512 = cos(_246);
    float2 _523 = float2x2(float2(_512, _510), float2(-_510, _512)) * _872;
    float2 _875 = _523;
    _875.y = _523.y * _472;
    float2 _543 = fma(_875, float2(1.0) / buffer.u_scaleVec2Vector[1], float2(0.5)) + buffer.u_pivotVec2Vector[1];
    float _265 = buffer.u_rotationFloatVector[2] * 0.01745329238474369049072265625;
    float2 _555 = (in.uv0 - buffer.u_positionVec2Vector[2]) - float2(0.5);
    float2 _878 = _555;
    _878.y = _555.y * _448;
    float _566 = sin(_265);
    float _568 = cos(_265);
    float2 _579 = float2x2(float2(_568, _566), float2(-_566, _568)) * _878;
    float2 _881 = _579;
    _881.y = _579.y * _472;
    float2 _599 = fma(_881, float2(1.0) / buffer.u_scaleVec2Vector[2], float2(0.5)) + buffer.u_pivotVec2Vector[2];
    float _284 = buffer.u_rotationFloatVector[3] * 0.01745329238474369049072265625;
    float2 _611 = (in.uv0 - buffer.u_positionVec2Vector[3]) - float2(0.5);
    float2 _884 = _611;
    _884.y = _611.y * _448;
    float _622 = sin(_284);
    float _624 = cos(_284);
    float2 _635 = float2x2(float2(_624, _622), float2(-_622, _624)) * _884;
    float2 _887 = _635;
    _887.y = _635.y * _472;
    float2 _655 = fma(_887, float2(1.0) / buffer.u_scaleVec2Vector[3], float2(0.5)) + buffer.u_pivotVec2Vector[3];
    float _303 = buffer.u_rotationFloatVector[4] * 0.01745329238474369049072265625;
    float2 _667 = (in.uv0 - buffer.u_positionVec2Vector[4]) - float2(0.5);
    float2 _890 = _667;
    _890.y = _667.y * _448;
    float _678 = sin(_303);
    float _680 = cos(_303);
    float2 _691 = float2x2(float2(_680, _678), float2(-_678, _680)) * _890;
    float2 _893 = _691;
    _893.y = _691.y * _472;
    float2 _711 = fma(_893, float2(1.0) / buffer.u_scaleVec2Vector[4], float2(0.5)) + buffer.u_pivotVec2Vector[4];
    float _322 = buffer.u_rotationFloatVector[5] * 0.01745329238474369049072265625;
    float2 _723 = (in.uv0 - buffer.u_positionVec2Vector[5]) - float2(0.5);
    float2 _896 = _723;
    _896.y = _723.y * _448;
    float _734 = sin(_322);
    float _736 = cos(_322);
    float2 _747 = float2x2(float2(_736, _734), float2(-_734, _736)) * _896;
    float2 _899 = _747;
    _899.y = _747.y * _472;
    float2 _767 = fma(_899, float2(1.0) / buffer.u_scaleVec2Vector[5], float2(0.5)) + buffer.u_pivotVec2Vector[5];
    float _339 = fast::max(buffer.minSamples, 2.0);
    float _357 = floor(fma(fast::max(buffer.maxSamples, _339) - _339, smoothstep(0.0, 0.20000000298023223876953125, length(_767 - _487)), _339));
    float4 _905;
    _905 = float4(0.0);
    float4 _423;
    for (float _904 = 0.0; _904 <= 256.0; _905 = _423, _904 += 1.0)
    {
        if (_904 >= _357)
        {
            break;
        }
        float _381 = _904 / (_357 - 1.0);
        float _778 = step(_381, 0.20000000298023223876953125);
        float _792 = step(_381, 0.4000000059604644775390625);
        float _807 = step(_381, 0.60000002384185791015625);
        float _822 = step(_381, 0.800000011920928955078125);
        float2 _836 = ((((mix(_487, _543, float2(_381 * 5.0)) * _778) + ((mix(_543, _599, float2(fma(_381, 5.0, -1.0))) * (1.0 - _778)) * _792)) + ((mix(_599, _655, float2(fma(_381, 5.0, -2.0))) * (1.0 - _792)) * _807)) + ((mix(_655, _711, float2(fma(_381, 5.0, -3.0))) * (1.0 - _807)) * _822)) + (mix(_711, _767, float2(fma(_381, 5.0, -4.0))) * (1.0 - _822));
        float _400 = step(buffer.mirrorEdge, 0.5);
        float2 _410 = (_836 * _400) + (abs(mod(_836 - float2(1.0), float2(2.0)) - float2(1.0)) * (1.0 - _400));
        float _850 = _410.x;
        float _853 = _410.y;
        _423 = _905 + (inputImageTexture.sample(inputImageTextureSmplr, _410) * (((step(0.0, _850) * step(0.0, _853)) * step(_850, 1.0)) * step(_853, 1.0)));
    }
    out.gl_FragColor = _905 / float4(_357);
    return out;
}

