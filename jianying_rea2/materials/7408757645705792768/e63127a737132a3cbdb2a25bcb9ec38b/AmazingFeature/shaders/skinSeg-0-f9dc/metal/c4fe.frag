#pragma clang diagnostic ignored "-Wmissing-prototypes"

#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

struct buffer_t
{
    float intensity;
    float coldWarmIntensity;
};

struct main0_out
{
    float4 gl_FragColor [[color(0)]];
};

struct main0_in
{
    float2 texcoord1 [[user(texcoord1)]];
};

static inline __attribute__((always_inline))
float4 filterFun(thread const float4& baseColor, texture2d<float> minTex, sampler minTexSmplr, texture2d<float> maxTex, sampler maxTexSmplr, thread const float& intensity)
{
    float slider_progress = abs(intensity);
    float4 curColor = baseColor;
    float4 textureColor = curColor;
    float blueColor = curColor.z * 16.0;
    float2 standardTableSize = float2(289.0, 17.0);
    float2 pixelSize = float2(1.0) / standardTableSize;
    float2 quad1 = float2(0.0);
    quad1.y = floor(floor(blueColor) / 17.0);
    quad1.x = floor(blueColor) - (quad1.y * 1.0);
    float2 quad2;
    quad2.y = floor(ceil(blueColor) / 17.0);
    quad2.x = ceil(blueColor) - (quad2.y * 1.0);
    float2 texPos1;
    texPos1.x = (((quad1.x * 1.0) / 17.0) + (0.5 / standardTableSize.x)) + ((0.0588235296308994293212890625 - (1.0 / standardTableSize.x)) * textureColor.x);
    texPos1.y = (((quad1.y * 1.0) / 1.0) + (0.5 / standardTableSize.y)) + ((1.0 - (1.0 / standardTableSize.y)) * textureColor.y);
    float2 texPos2;
    texPos2.x = (((quad2.x * 1.0) / 17.0) + (0.5 / standardTableSize.x)) + ((0.0588235296308994293212890625 - (1.0 / standardTableSize.x)) * textureColor.x);
    texPos2.y = (((quad2.y * 1.0) / 1.0) + (0.5 / standardTableSize.y)) + ((1.0 - (1.0 / standardTableSize.y)) * textureColor.y);
    float alpha = fract(blueColor);
    float4 newColor = float4(0.0);
    if (intensity < 0.0)
    {
        float4 newColor1 = minTex.sample(minTexSmplr, texPos1);
        float4 newColor2 = minTex.sample(minTexSmplr, texPos2);
        newColor = mix(newColor1, newColor2, float4(alpha));
    }
    else
    {
        float4 newColor1_1 = maxTex.sample(maxTexSmplr, texPos1);
        float4 newColor2_1 = maxTex.sample(maxTexSmplr, texPos2);
        newColor = mix(newColor1_1, newColor2_1, float4(alpha));
    }
    newColor = mix(curColor, newColor, float4(slider_progress));
    return newColor;
}

static inline __attribute__((always_inline))
float blendSoftLight(thread const float& base, thread const float& blend)
{
    float _36;
    if (blend < 0.5)
    {
        _36 = ((2.0 * base) * blend) + ((base * base) * (1.0 - (2.0 * blend)));
    }
    else
    {
        _36 = (sqrt(base) * ((2.0 * blend) - 1.0)) + ((2.0 * base) * (1.0 - blend));
    }
    return _36;
}

static inline __attribute__((always_inline))
float3 blendSoftLight(thread const float3& base, thread const float3& blend)
{
    float param = base.x;
    float param_1 = blend.x;
    float param_2 = base.y;
    float param_3 = blend.y;
    float param_4 = base.z;
    float param_5 = blend.z;
    return float3(blendSoftLight(param, param_1), blendSoftLight(param_2, param_3), blendSoftLight(param_4, param_5));
}

fragment main0_out main0(main0_in in [[stage_in]], constant buffer_t& buffer, texture2d<float> inputTexture [[texture(0)]], texture2d<float> filterBgTexture [[texture(1)]], texture2d<float> filterSkinTexture [[texture(2)]], texture2d<float> ganTexture [[texture(3)]], texture2d<float> lut_min [[texture(4)]], texture2d<float> lut_max [[texture(5)]], texture2d<float> u_AlbedoTexture [[texture(6)]], sampler inputTextureSmplr [[sampler(0)]], sampler filterBgTextureSmplr [[sampler(1)]], sampler filterSkinTextureSmplr [[sampler(2)]], sampler ganTextureSmplr [[sampler(3)]], sampler lut_minSmplr [[sampler(4)]], sampler lut_maxSmplr [[sampler(5)]], sampler u_AlbedoTextureSmplr [[sampler(6)]])
{
    main0_out out = {};
    float4 textureColor1 = inputTexture.sample(inputTextureSmplr, in.texcoord1);
    float inputImageAlpha = textureColor1.w;
    textureColor1 = fast::clamp(textureColor1, float4(0.0), float4(1.0));
    float blueColor = textureColor1.z * 63.0;
    float2 quad1;
    quad1.y = floor(floor(blueColor) / 8.0);
    quad1.x = floor(blueColor) - (quad1.y * 8.0);
    float2 texPos1 = ((quad1 * 0.125) + float2(0.0009765625)) + (textureColor1.xy * 0.123046875);
    float4 newColor12 = filterBgTexture.sample(filterBgTextureSmplr, texPos1);
    float4 newColor22 = filterSkinTexture.sample(filterSkinTextureSmplr, texPos1);
    float2 maskCoord = float2(in.texcoord1.x, 1.0 - in.texcoord1.y);
    float mask = ganTexture.sample(ganTextureSmplr, maskCoord).w;
    float3 final = mix(newColor12.xyz, newColor22.xyz, float3(mask));
    float4 resultTemp = float4(mix(textureColor1.xyz, final, float3(buffer.intensity)), 1.0);
    float cwIntensity = 2.0 * buffer.coldWarmIntensity;
    if (cwIntensity < 0.0)
    {
        cwIntensity *= 0.20000000298023223876953125;
    }
    else
    {
        cwIntensity *= 0.300000011920928955078125;
    }
    float4 param = resultTemp;
    float param_1 = cwIntensity * mask;
    float4 result = filterFun(param, lut_min, lut_minSmplr, lut_max, lut_maxSmplr, param_1);
    float4 tex = u_AlbedoTexture.sample(u_AlbedoTextureSmplr, in.texcoord1);
    float3 param_2 = result.xyz;
    float3 param_3 = fast::clamp(tex.xyz / float3(tex.w), float3(0.0), float3(1.0));
    float4 dst = float4(blendSoftLight(param_2, param_3), 1.0);
    dst = mix(result, dst, float4(tex.w));
    float xiurongIntensity = 0.1500000059604644775390625 * buffer.intensity;
    result = mix(result, dst, float4(xiurongIntensity));
    out.gl_FragColor = float4(result.xyz, inputImageAlpha);
    return out;
}

