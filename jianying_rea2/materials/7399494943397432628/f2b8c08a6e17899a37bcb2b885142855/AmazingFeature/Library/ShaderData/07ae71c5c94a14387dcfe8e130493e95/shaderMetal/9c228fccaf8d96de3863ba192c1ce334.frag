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
    int inputWidth;
    int inputHeight;
    float blurSize;
};

struct main0_out
{
    float4 gl_FragColor [[color(0)]];
};

struct main0_in
{
    float2 uv [[user(uv)]];
};

fragment main0_out main0(main0_in in [[stage_in]], constant buffer_t& buffer, texture2d<float> inputImageTexture [[texture(0)]], sampler inputImageTextureSmplr [[sampler(0)]])
{
    main0_out out = {};
    spvUnsafeArray<float, 9> half_gaussian_weight;
    half_gaussian_weight[0] = 0.20000000298023223876953125;
    half_gaussian_weight[1] = 0.189999997615814208984375;
    half_gaussian_weight[2] = 0.17000000178813934326171875;
    half_gaussian_weight[3] = 0.1500000059604644775390625;
    half_gaussian_weight[4] = 0.12999999523162841796875;
    half_gaussian_weight[5] = 0.10999999940395355224609375;
    half_gaussian_weight[6] = 0.07999999821186065673828125;
    half_gaussian_weight[7] = 0.0500000007450580596923828125;
    half_gaussian_weight[8] = 0.0199999995529651641845703125;
    float2 _73 = float2(buffer.blurSize / float(buffer.inputWidth), buffer.blurSize / float(buffer.inputHeight)) * 1.25;
    float4 _83 = inputImageTexture.sample(inputImageTextureSmplr, in.uv);
    float4 _159;
    float _160;
    _160 = half_gaussian_weight[0];
    _159 = float4(0.0);
    for (int _158 = 1; _158 <= 8; )
    {
        _160 = fma(half_gaussian_weight[_158], 2.0, _160);
        _159 = (_159 + (inputImageTexture.sample(inputImageTextureSmplr, fma(float2(0.0, float(_158)), _73, in.uv)) * half_gaussian_weight[_158])) + (inputImageTexture.sample(inputImageTextureSmplr, fma(float2(0.0, float(-_158)), _73, in.uv)) * half_gaussian_weight[_158]);
        _158++;
        continue;
    }
    out.gl_FragColor = (_159 + (_83 * half_gaussian_weight[0])) / float4(_160);
    return out;
}

