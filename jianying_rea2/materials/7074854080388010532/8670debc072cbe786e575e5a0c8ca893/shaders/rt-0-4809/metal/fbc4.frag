#pragma clang diagnostic ignored "-Wmissing-prototypes"

#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

struct buffer_t
{
    float isBlur;
    float angle;
    float blurStep;
    float2 texSize;
    float fade;
    float first_frame;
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
float4 gauss_blur(texture2d<float> inputTexture, sampler inputTextureSmplr, thread const float2& uv, thread const float& angle, thread const float& blurSize, thread const float2& uRenderSize)
{
    float radian = (3.141592502593994140625 * angle) / 180.0;
    float2 dir = float2(cos(radian), sin(radian));
    float4 result = float4(0.0);
    float ratio = uRenderSize.x / uRenderSize.y;
    float2 unit_uv = (float2(blurSize) * ratio) / float2(1000.0);
    float4 centerPixel = inputTexture.sample(inputTextureSmplr, uv);
    float sum_weight = 1.0;
    float2 curPositiveCoordinate = uv;
    float2 curNegativeCoordinate = uv;
    for (int i = 1; i <= 16; i++)
    {
        curPositiveCoordinate += (dir * unit_uv);
        curNegativeCoordinate -= (dir * unit_uv);
        float param = float(i);
        float fX = Gaussian(param);
        centerPixel += (inputTexture.sample(inputTextureSmplr, curPositiveCoordinate) * fX);
        centerPixel += (inputTexture.sample(inputTextureSmplr, curNegativeCoordinate) * fX);
        sum_weight += (fX * 2.0);
    }
    result = centerPixel / float4(sum_weight);
    return result;
}

fragment main0_out main0(main0_in in [[stage_in]], constant buffer_t& buffer, texture2d<float> _MainTex [[texture(0)]], sampler _MainTexSmplr [[sampler(0)]])
{
    main0_out out = {};
    float2 uv1 = in.uv0;
    float4 color = _MainTex.sample(_MainTexSmplr, uv1);
    if (buffer.isBlur > 0.5)
    {
        float2 param = uv1;
        float param_1 = buffer.angle;
        float param_2 = buffer.blurStep;
        float2 param_3 = buffer.texSize;
        color = gauss_blur(_MainTex, _MainTexSmplr, param, param_1, param_2, param_3);
    }
    out.gl_FragColor = color * buffer.fade;
    if (buffer.first_frame > 0.5)
    {
        out.gl_FragColor = color * 0.0;
    }
    return out;
}

