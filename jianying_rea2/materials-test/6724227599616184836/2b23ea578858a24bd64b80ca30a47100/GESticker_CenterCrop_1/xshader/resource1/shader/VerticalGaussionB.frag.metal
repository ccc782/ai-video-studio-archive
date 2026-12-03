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
    for (int _277 = 0; _277 <= 15; )
    {
        half_gaussian_weight[_277] = exp(float(_277) * (-0.00124999997206032276153564453125));
        _277++;
        continue;
    }
    float _278;
    if (buffer.progress < 0.5)
    {
        _278 = ((((16.0 * buffer.progress) * buffer.progress) * buffer.progress) * buffer.progress) * buffer.progress;
    }
    else
    {
        float _262 = buffer.progress - 1.0;
        _278 = fma((((16.0 * _262) * _262) * _262) * _262, _262, 1.0);
    }
    float2 _162 = (float2(1.0 / float(buffer.inputWidth), 1.0 / float(buffer.inputHeight)) * 1.25) * fma(0.5 - fast::clamp(_278, 0.5, 1.0), 2.5, 1.25);
    float4 _166 = inputImageTexture.sample(inputImageTextureSmplr, in.texCoord);
    float4 _280;
    float _282;
    _282 = half_gaussian_weight[0];
    _280 = float4(0.0);
    for (int _279 = 15; _279 >= 1; )
    {
        _282 = fma(half_gaussian_weight[_279], 2.0, _282);
        _280 = (_280 + (inputImageTexture.sample(inputImageTextureSmplr, fma(float2(float(_279), 0.0), _162, in.texCoord)) * half_gaussian_weight[_279])) + (inputImageTexture.sample(inputImageTextureSmplr, fma(float2(float(-_279), 0.0), _162, in.texCoord)) * half_gaussian_weight[_279]);
        _279--;
        continue;
    }
    out.gl_FragColor = (_280 + (_166 * half_gaussian_weight[0])) / float4(_282);
    return out;
}

