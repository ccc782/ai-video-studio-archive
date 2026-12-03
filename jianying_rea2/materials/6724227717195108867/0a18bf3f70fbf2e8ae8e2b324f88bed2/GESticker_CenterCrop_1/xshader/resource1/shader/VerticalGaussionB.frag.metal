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
    float progress;
};

struct main0_out
{
    float4 gl_FragColor [[color(0)]];
};

struct main0_in
{
    float2 texCoord [[user(texCoord)]];
};

fragment main0_out main0(main0_in in [[stage_in]], constant buffer_t& buffer, texture2d<float> inputImageTexture [[texture(0)]], sampler inputImageTextureSmplr [[sampler(0)]])
{
    main0_out out = {};
    spvUnsafeArray<float, 16> half_gaussian_weight;
    for (int _287 = 0; _287 <= 15; )
    {
        half_gaussian_weight[_287] = exp(float(_287) * (-0.00124999997206032276153564453125));
        _287++;
        continue;
    }
    float _288;
    if (buffer.progress < 0.5)
    {
        _288 = ((((16.0 * buffer.progress) * buffer.progress) * buffer.progress) * buffer.progress) * buffer.progress;
    }
    else
    {
        float _272 = buffer.progress - 1.0;
        _288 = fma((((16.0 * _272) * _272) * _272) * _272, _272, 1.0);
    }
    float2 _161 = (float2(1.0 / float(buffer.inputWidth), 1.0 / float(buffer.inputHeight)) * 1.25) * fma(0.5 - fast::clamp(_288, 0.5, 1.0), 2.5, 1.25);
    float4 _165 = inputImageTexture.sample(inputImageTextureSmplr, in.texCoord);
    float3 _290;
    float _292;
    _292 = half_gaussian_weight[0];
    _290 = float3(0.0);
    for (int _289 = 15; _289 >= 1; )
    {
        _292 = fma(half_gaussian_weight[_289], 2.0, _292);
        _290 = (_290 + (inputImageTexture.sample(inputImageTextureSmplr, fma(float2(float(_289), 0.0), _161, in.texCoord)).xyz * half_gaussian_weight[_289])) + (inputImageTexture.sample(inputImageTextureSmplr, fma(float2(float(-_289), 0.0), _161, in.texCoord)).xyz * half_gaussian_weight[_289]);
        _289--;
        continue;
    }
    out.gl_FragColor = float4((_290 + (_165.xyz * half_gaussian_weight[0])) / float3(_292), 1.0);
    return out;
}

