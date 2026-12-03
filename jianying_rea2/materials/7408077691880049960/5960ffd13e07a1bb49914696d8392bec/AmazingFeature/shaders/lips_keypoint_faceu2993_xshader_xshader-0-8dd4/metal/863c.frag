#pragma clang diagnostic ignored "-Wmissing-prototypes"

#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

struct buffer_t
{
    int openMouth;
    float enableWhitenTeeth;
    float intensity;
    float opacity;
};

struct main0_out
{
    float4 gl_FragColor [[color(0)]];
};

struct main0_in
{
    float2 texCoord [[user(texCoord)]];
    float2 sucaiTexCoord [[user(sucaiTexCoord)]];
};

static inline __attribute__((always_inline))
float4 textureFromInput(thread const float2& coord, texture2d<float> u_FBOTexture, sampler u_FBOTextureSmplr)
{
    float4 result = u_FBOTexture.sample(u_FBOTextureSmplr, coord);
    return result;
}

static inline __attribute__((always_inline))
float4 lut(texture2d<float> lutTexture, sampler lutTextureSmplr, thread const float4& textureColor)
{
    float blueColor = textureColor.z * 15.0;
    float2 quad1;
    quad1.y = fast::max(fast::min(4.0, floor(floor(blueColor) * 0.25)), 0.0);
    quad1.x = fast::max(fast::min(4.0, floor(blueColor) - (quad1.y * 4.0)), 0.0);
    float2 quad2;
    quad2.y = fast::max(fast::min(floor(ceil(blueColor) * 0.25), 4.0), 0.0);
    quad2.x = fast::max(fast::min(ceil(blueColor) - (quad2.y * 4.0), 4.0), 0.0);
    float2 texPos1;
    texPos1.x = ((quad1.x * 0.25) + 0.0078125) + (0.234375 * textureColor.x);
    texPos1.y = ((quad1.y * 0.25) + 0.0078125) + (0.234375 * textureColor.y);
    texPos1.y = texPos1.y;
    float2 texPos2;
    texPos2.x = ((quad2.x * 0.25) + 0.0078125) + (0.234375 * textureColor.x);
    texPos2.y = ((quad2.y * 0.25) + 0.0078125) + (0.234375 * textureColor.y);
    texPos2.y = texPos2.y;
    float4 newColor1 = lutTexture.sample(lutTextureSmplr, texPos1);
    float4 newColor2 = lutTexture.sample(lutTextureSmplr, texPos2);
    float4 newColor = mix(newColor1, newColor2, float4(fract(blueColor)));
    return newColor;
}

fragment main0_out main0(main0_in in [[stage_in]], constant buffer_t& buffer, texture2d<float> u_FBOTexture [[texture(0)]], texture2d<float> maskImageTexture [[texture(1)]], texture2d<float> lutImageTexture [[texture(2)]], sampler u_FBOTextureSmplr [[sampler(0)]], sampler maskImageTextureSmplr [[sampler(1)]], sampler lutImageTextureSmplr [[sampler(2)]])
{
    main0_out out = {};
    float2 param = in.texCoord;
    float4 src = textureFromInput(param, u_FBOTexture, u_FBOTextureSmplr);
    float4 mask = maskImageTexture.sample(maskImageTextureSmplr, in.sucaiTexCoord);
    float _162;
    if (buffer.openMouth > 0)
    {
        _162 = mask.y;
    }
    else
    {
        _162 = mask.x;
    }
    float alpha = _162;
    float3 colorRes = src.xyz;
    if ((buffer.openMouth > 0) && (buffer.enableWhitenTeeth > 0.0))
    {
        float teethAlpha = mask.z;
        float4 param_1 = float4(colorRes, 1.0);
        float4 tem = lut(lutImageTexture, lutImageTextureSmplr, param_1);
        colorRes = mix(colorRes, tem.xyz, float3((teethAlpha * 1.39999997615814208984375) * buffer.intensity));
        alpha += teethAlpha;
    }
    colorRes = mix(src.xyz, colorRes, float3(buffer.intensity * buffer.opacity));
    out.gl_FragColor = float4(colorRes, src.w);
    return out;
}

