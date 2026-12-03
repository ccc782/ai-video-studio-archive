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
    for (int _265 = 0; _265 <= 15; )
    {
        half_gaussian_weight[_265] = exp(float(_265) * (-0.00124999997206032276153564453125));
        _265++;
        continue;
    }
    float _266;
    if (buffer.progress < 0.5)
    {
        _266 = ((((16.0 * buffer.progress) * buffer.progress) * buffer.progress) * buffer.progress) * buffer.progress;
    }
    else
    {
        float _250 = buffer.progress - 1.0;
        _266 = fma((((16.0 * _250) * _250) * _250) * _250, _250, 1.0);
    }
    float2 _146 = (float2(1.0 / float(buffer.inputWidth), 1.0 / float(buffer.inputHeight)) * 1.25) * (fast::clamp(_266 * 2.0, 0.0, 1.0) * 1.25);
    float4 _154 = inputImageTexture.sample(inputImageTextureSmplr, in.texCoord);
    float4 _268;
    float _270;
    _270 = half_gaussian_weight[0];
    _268 = float4(0.0);
    for (int _267 = 1; _267 <= 15; )
    {
        _270 = fma(half_gaussian_weight[_267], 2.0, _270);
        _268 = (_268 + (inputImageTexture.sample(inputImageTextureSmplr, fma(float2(float(_267), 0.0), _146, in.texCoord)) * half_gaussian_weight[_267])) + (inputImageTexture.sample(inputImageTextureSmplr, fma(float2(float(-_267), 0.0), _146, in.texCoord)) * half_gaussian_weight[_267]);
        _267++;
        continue;
    }
    out.gl_FragColor = (_268 + (_154 * half_gaussian_weight[0])) / float4(_270);
    return out;
}

