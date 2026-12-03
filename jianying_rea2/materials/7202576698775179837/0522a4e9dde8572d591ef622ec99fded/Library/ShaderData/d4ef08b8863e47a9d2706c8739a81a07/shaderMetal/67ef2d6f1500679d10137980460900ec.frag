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

struct buffer_t
{
    float u_StrengthY;
    float blurscale1;
    float4 u_ScreenParams;
};

struct main0_out
{
    float4 gl_FragColor [[color(0)]];
};

struct main0_in
{
    float2 uv0 [[user(uv0)]];
};

fragment main0_out main0(main0_in in [[stage_in]], constant buffer_t& buffer, texture2d<float> inputTextureY [[texture(0)]], sampler inputTextureYSmplr [[sampler(0)]])
{
    main0_out out = {};
    float _167 = buffer.u_StrengthY * buffer.blurscale1;
    spvUnsafeArray<float, 9> _185;
    _185[0] = 0.20000000298023223876953125;
    _185[1] = 0.189999997615814208984375;
    _185[2] = 0.17000000178813934326171875;
    _185[3] = 0.1500000059604644775390625;
    _185[4] = 0.12999999523162841796875;
    _185[5] = 0.10999999940395355224609375;
    _185[6] = 0.07999999821186065673828125;
    _185[7] = 0.0500000007450580596923828125;
    _185[8] = 0.0199999995529651641845703125;
    float2 _222 = float2(_167 / buffer.u_ScreenParams.x, _167 / buffer.u_ScreenParams.y) * 1.25;
    float4 _225 = inputTextureY.sample(inputTextureYSmplr, in.uv0);
    float4 _286;
    float _287;
    float2 _288;
    float2 _289;
    _289 = in.uv0;
    _288 = in.uv0;
    _287 = _185[0];
    _286 = float4(0.0);
    for (int _285 = 1; _285 < 9; )
    {
        float2 _242 = fma(float2(7.5497901264043321134522557258606e-08, 1.0), _222, _288);
        float2 _247 = fma(float2(-7.5497901264043321134522557258606e-08, -1.0), _222, _289);
        _289 = _247;
        _288 = _242;
        _287 = fma(_185[_285], 2.0, _287);
        _286 = (_286 + (inputTextureY.sample(inputTextureYSmplr, _242) * _185[_285])) + (inputTextureY.sample(inputTextureYSmplr, _247) * _185[_285]);
        _285++;
        continue;
    }
    out.gl_FragColor = ((_286 + (_225 * _185[0])) / float4(_287)) * 1.10000002384185791015625;
    return out;
}

