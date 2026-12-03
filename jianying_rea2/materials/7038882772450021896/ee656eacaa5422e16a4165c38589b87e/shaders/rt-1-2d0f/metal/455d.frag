#pragma clang diagnostic ignored "-Wmissing-prototypes"

#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

struct buffer_t
{
    float2 ratio;
    float u_blurSize;
    float appear;
};

struct main0_out
{
    float4 gl_FragColor [[color(0)]];
};

struct main0_in
{
    float2 uv0 [[user(uv0)]];
};

static inline __attribute__((always_inline))
float Gaussian(thread const float& x)
{
    float sigma = 5.5;
    return exp((-(x * x)) / ((2.0 * sigma) * sigma));
}

static inline __attribute__((always_inline))
float4 gauss_blur(texture2d<float> inputTexture, sampler inputTextureSmplr, thread const float2& uv, thread const float& blurSize, constant float2& ratio)
{
    float4 result = float4(0.0);
    float2 unit_uv = (float2(blurSize) * ratio) / float2(1000.0);
    float4 centerPixel = inputTexture.sample(inputTextureSmplr, uv);
    float sum_weight = 1.0;
    float2 curPositiveCoordinate = uv;
    float2 curNegativeCoordinate = uv;
    for (int i = 1; i <= 16; i++)
    {
        curPositiveCoordinate += (float2(1.0, 0.0) * unit_uv);
        curNegativeCoordinate -= (float2(1.0, 0.0) * unit_uv);
        float param = float(i);
        float fX = Gaussian(param);
        centerPixel += (inputTexture.sample(inputTextureSmplr, curPositiveCoordinate) * fX);
        centerPixel += (inputTexture.sample(inputTextureSmplr, curNegativeCoordinate) * fX);
        sum_weight += (fX * 2.0);
    }
    result = centerPixel / float4(sum_weight);
    return result;
}

fragment main0_out main0(main0_in in [[stage_in]], constant buffer_t& buffer, texture2d<float> inputTex [[texture(0)]], sampler inputTexSmplr [[sampler(0)]])
{
    main0_out out = {};
    float2 param = in.uv0;
    float param_1 = buffer.u_blurSize;
    out.gl_FragColor = gauss_blur(inputTex, inputTexSmplr, param, param_1, buffer.ratio);
    out.gl_FragColor *= buffer.appear;
    return out;
}

