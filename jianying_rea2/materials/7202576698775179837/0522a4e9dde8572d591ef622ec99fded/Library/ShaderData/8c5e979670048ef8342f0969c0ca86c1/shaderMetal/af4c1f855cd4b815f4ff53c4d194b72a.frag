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
    float u_StrengthX;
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

fragment main0_out main0(main0_in in [[stage_in]], constant buffer_t& buffer, texture2d<float> inputTextureX [[texture(0)]], sampler inputTextureXSmplr [[sampler(0)]])
{
    main0_out out = {};
    float _166 = buffer.u_StrengthX * buffer.blurscale1;
    spvUnsafeArray<float, 9> _182;
    _182[0] = 0.20000000298023223876953125;
    _182[1] = 0.189999997615814208984375;
    _182[2] = 0.17000000178813934326171875;
    _182[3] = 0.1500000059604644775390625;
    _182[4] = 0.12999999523162841796875;
    _182[5] = 0.10999999940395355224609375;
    _182[6] = 0.07999999821186065673828125;
    _182[7] = 0.0500000007450580596923828125;
    _182[8] = 0.0199999995529651641845703125;
    float2 _219 = float2(_166 / buffer.u_ScreenParams.x, _166 / buffer.u_ScreenParams.y) * 1.25;
    float4 _222 = inputTextureX.sample(inputTextureXSmplr, in.uv0);
    float4 _283;
    float _284;
    float2 _285;
    float2 _286;
    _286 = in.uv0;
    _285 = in.uv0;
    _284 = _182[0];
    _283 = float4(0.0);
    for (int _282 = 1; _282 < 9; )
    {
        float2 _239 = fma(float2(1.0, 0.0), _219, _285);
        float2 _244 = fma(float2(-1.0, -0.0), _219, _286);
        _286 = _244;
        _285 = _239;
        _284 = fma(_182[_282], 2.0, _284);
        _283 = (_283 + (inputTextureX.sample(inputTextureXSmplr, _239) * _182[_282])) + (inputTextureX.sample(inputTextureXSmplr, _244) * _182[_282]);
        _282++;
        continue;
    }
    out.gl_FragColor = (_283 + (_222 * _182[0])) / float4(_284);
    return out;
}

