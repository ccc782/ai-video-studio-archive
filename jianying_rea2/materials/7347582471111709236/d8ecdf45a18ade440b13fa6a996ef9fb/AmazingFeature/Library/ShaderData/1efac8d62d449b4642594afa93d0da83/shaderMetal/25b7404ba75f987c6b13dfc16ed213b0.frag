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
    float u_minSamples;
    float u_maxSamples;
    float u_dither;
    float u_mirrorEdge;
};

struct main0_out
{
    float4 gl_FragColor [[color(0)]];
};

struct main0_in
{
    float2 uv0 [[user(uv0)]];
};

fragment main0_out main0(main0_in in [[stage_in]], constant buffer_t& buffer, texture2d<float> u_inputImageTexture [[texture(0)]], sampler u_inputImageTextureSmplr [[sampler(0)]])
{
    main0_out out = {};
    float _254 = buffer.u_rotationFloatVector[0] * 0.01745329238474369049072265625;
    float2 _496 = (in.uv0 - buffer.u_positionVec2Vector[0]) - float2(0.5);
    float _501 = buffer.u_ScreenParams.y / buffer.u_ScreenParams.x;
    float2 _945 = _496;
    _945.y = _496.y * _501;
    float _507 = sin(_254);
    float _509 = cos(_254);
    float2 _520 = float2x2(float2(_509, _507), float2(-_507, _509)) * _945;
    float _525 = buffer.u_ScreenParams.x / buffer.u_ScreenParams.y;
    float2 _948 = _520;
    _948.y = _520.y * _525;
    float2 _540 = fma(_948, float2(1.0) / buffer.u_scaleVec2Vector[0], float2(0.5)) + buffer.u_pivotVec2Vector[0];
    float _279 = buffer.u_rotationFloatVector[1] * 0.01745329238474369049072265625;
    float2 _552 = (in.uv0 - buffer.u_positionVec2Vector[1]) - float2(0.5);
    float2 _951 = _552;
    _951.y = _552.y * _501;
    float _563 = sin(_279);
    float _565 = cos(_279);
    float2 _576 = float2x2(float2(_565, _563), float2(-_563, _565)) * _951;
    float2 _954 = _576;
    _954.y = _576.y * _525;
    float2 _596 = fma(_954, float2(1.0) / buffer.u_scaleVec2Vector[1], float2(0.5)) + buffer.u_pivotVec2Vector[1];
    float _298 = buffer.u_rotationFloatVector[2] * 0.01745329238474369049072265625;
    float2 _608 = (in.uv0 - buffer.u_positionVec2Vector[2]) - float2(0.5);
    float2 _957 = _608;
    _957.y = _608.y * _501;
    float _619 = sin(_298);
    float _621 = cos(_298);
    float2 _632 = float2x2(float2(_621, _619), float2(-_619, _621)) * _957;
    float2 _960 = _632;
    _960.y = _632.y * _525;
    float2 _652 = fma(_960, float2(1.0) / buffer.u_scaleVec2Vector[2], float2(0.5)) + buffer.u_pivotVec2Vector[2];
    float _317 = buffer.u_rotationFloatVector[3] * 0.01745329238474369049072265625;
    float2 _664 = (in.uv0 - buffer.u_positionVec2Vector[3]) - float2(0.5);
    float2 _963 = _664;
    _963.y = _664.y * _501;
    float _675 = sin(_317);
    float _677 = cos(_317);
    float2 _688 = float2x2(float2(_677, _675), float2(-_675, _677)) * _963;
    float2 _966 = _688;
    _966.y = _688.y * _525;
    float2 _708 = fma(_966, float2(1.0) / buffer.u_scaleVec2Vector[3], float2(0.5)) + buffer.u_pivotVec2Vector[3];
    float _336 = buffer.u_rotationFloatVector[4] * 0.01745329238474369049072265625;
    float2 _720 = (in.uv0 - buffer.u_positionVec2Vector[4]) - float2(0.5);
    float2 _969 = _720;
    _969.y = _720.y * _501;
    float _731 = sin(_336);
    float _733 = cos(_336);
    float2 _744 = float2x2(float2(_733, _731), float2(-_731, _733)) * _969;
    float2 _972 = _744;
    _972.y = _744.y * _525;
    float2 _764 = fma(_972, float2(1.0) / buffer.u_scaleVec2Vector[4], float2(0.5)) + buffer.u_pivotVec2Vector[4];
    float _355 = buffer.u_rotationFloatVector[5] * 0.01745329238474369049072265625;
    float2 _776 = (in.uv0 - buffer.u_positionVec2Vector[5]) - float2(0.5);
    float2 _975 = _776;
    _975.y = _776.y * _501;
    float _787 = sin(_355);
    float _789 = cos(_355);
    float2 _800 = float2x2(float2(_789, _787), float2(-_787, _789)) * _975;
    float2 _978 = _800;
    _978.y = _800.y * _525;
    float2 _820 = fma(_978, float2(1.0) / buffer.u_scaleVec2Vector[5], float2(0.5)) + buffer.u_pivotVec2Vector[5];
    float _372 = fast::max(buffer.u_minSamples, 2.0);
    float _390 = floor(fma(fast::max(buffer.u_maxSamples, _372) - _372, smoothstep(0.0, 0.20000000298023223876953125, length(_820 - _540)), _372));
    float4 _987;
    _987 = float4(0.0);
    float4 _476;
    for (float _986 = 0.0; _986 <= 256.0; _987 = _476, _986 += 1.0)
    {
        if (_986 >= _390)
        {
            break;
        }
        float2 _829 = fract(float2(_986 + in.uv0.x, _986 * in.uv0.y) * 13.5170001983642578125);
        float2 _838 = _829 + float2(dot(_829, _829.yx + float2(22.5410003662109375)));
        float _842 = _838.y;
        float _434 = (_986 / (_390 - 1.0)) + ((buffer.u_dither * (fract((_838.x + _842) * _842) - 0.5)) / _390);
        float _857 = step(_434, 0.20000000298023223876953125);
        float _871 = step(_434, 0.4000000059604644775390625);
        float _886 = step(_434, 0.60000002384185791015625);
        float _901 = step(_434, 0.800000011920928955078125);
        float2 _915 = ((((mix(_540, _596, float2(_434 * 5.0)) * _857) + ((mix(_596, _652, float2(fma(_434, 5.0, -1.0))) * (1.0 - _857)) * _871)) + ((mix(_652, _708, float2(fma(_434, 5.0, -2.0))) * (1.0 - _871)) * _886)) + ((mix(_708, _764, float2(fma(_434, 5.0, -3.0))) * (1.0 - _886)) * _901)) + (mix(_764, _820, float2(fma(_434, 5.0, -4.0))) * (1.0 - _901));
        float _453 = step(buffer.u_mirrorEdge, 0.5);
        float2 _463 = (_915 * _453) + (abs(mod(_915 - float2(1.0), float2(2.0)) - float2(1.0)) * (1.0 - _453));
        float _929 = _463.x;
        float _932 = _463.y;
        _476 = _987 + (u_inputImageTexture.sample(u_inputImageTextureSmplr, _463) * (((step(0.0, _929) * step(0.0, _932)) * step(_929, 1.0)) * step(_932, 1.0)));
    }
    out.gl_FragColor = _987 / float4(_390);
    return out;
}

