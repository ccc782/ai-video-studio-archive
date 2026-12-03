#pragma clang diagnostic ignored "-Wmissing-prototypes"
#define AMAZING_USE_SUCAI 1
#define AMAZING_USE_BLENDMODE_COLOR 1

#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

struct buffer_t
{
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
float4 textureFromInput(texture2d<float> u_FBOTexture, sampler u_FBOTextureSmplr, thread float2& texCoord)
{
    float4 result = u_FBOTexture.sample(u_FBOTextureSmplr, texCoord);
    return result;
}

static inline __attribute__((always_inline))
float getgray(thread const float3& col)
{
    return dot(col, float3(0.2989999949932098388671875, 0.58700001239776611328125, 0.114000000059604644775390625));
}

static inline __attribute__((always_inline))
float3 BlendColor(thread const float3& base, thread const float3& blend)
{
    float3 resultCol = float3(0.0);
    float3 param = blend;
    float blendGray = getgray(param);
    float3 param_1 = base;
    float baseGray = getgray(param_1);
    if (blendGray > baseGray)
    {
        resultCol = blend * (baseGray / blendGray);
    }
    else
    {
        float3 overcol = (float3(1.0) * (baseGray - blendGray)) + blend;
        bool _93 = overcol.x > 1.0;
        bool _101;
        if (!_93)
        {
            _101 = overcol.y > 1.0;
        }
        else
        {
            _101 = _93;
        }
        bool _109;
        if (!_101)
        {
            _109 = overcol.z > 1.0;
        }
        else
        {
            _109 = _101;
        }
        if (_109)
        {
        }
        resultCol = overcol;
    }
    return resultCol;
}

static inline __attribute__((always_inline))
float3 BlendColor(thread const float3& base, thread const float3& blend, thread const float& opacity)
{
    float3 param = base;
    float3 param_1 = blend;
    return (BlendColor(param, param_1) * opacity) + (base * (1.0 - opacity));
}

static inline __attribute__((always_inline))
float3 ApplyBlendMode(thread const float3& base, thread const float3& blend, thread const float& opacity)
{
    float3 ret = blend;
    
#ifdef AMAZING_USE_BLENDMODE_COLOR
    float3 param = base;
    float3 param_1 = blend;
    float param_2 = opacity;
    ret = BlendColor(param, param_1, param_2);
#endif
    return ret;
}

fragment main0_out main0(main0_in in [[stage_in]], constant buffer_t& buffer, texture2d<float> u_FBOTexture [[texture(0)]], texture2d<float> sucaiImageTexture [[texture(1)]], sampler u_FBOTextureSmplr [[sampler(0)]], sampler sucaiImageTextureSmplr [[sampler(1)]])
{
    main0_out out = {};
    float4 src = textureFromInput(u_FBOTexture, u_FBOTextureSmplr, in.texCoord);
    float nonZeroSrcAlpha = (step(0.0, -src.w) * 9.9999999747524270787835121154785e-07) + src.w;
    float3 srcColor = fast::clamp(src.xyz / float3(nonZeroSrcAlpha), float3(0.0), float3(1.0));
    float3 blendColor = srcColor;
    float blendAlpha = src.w;

#ifdef AMAZING_USE_SUCAI
    float4 sucai = sucaiImageTexture.sample(sucaiImageTextureSmplr, in.sucaiTexCoord) * fast::clamp(buffer.intensity * buffer.opacity, 0.0, 1.0);
    float nonZeroSucaiAlpha = (step(0.0, -sucai.w) * 9.9999999747524270787835121154785e-07) + sucai.w;
    float3 param = blendColor;
    float3 param_1 = fast::clamp(sucai.xyz / float3(nonZeroSucaiAlpha), float3(0.0), float3(1.0));
    float param_2 = 1.0;
    float3 _204 = ApplyBlendMode(param, param_1, param_2);
    sucai.x = _204.x;
    sucai.y = _204.y;
    sucai.z = _204.z;
    blendColor = mix(blendColor, sucai.xyz, float3(sucai.w));
    blendAlpha = mix(sucai.w, 1.0, blendAlpha);
#endif
    out.gl_FragColor = float4(blendColor, 1.0) * blendAlpha;
    return out;
}
