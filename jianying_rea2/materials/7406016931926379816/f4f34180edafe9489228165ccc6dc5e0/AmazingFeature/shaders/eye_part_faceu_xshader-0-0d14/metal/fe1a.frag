#pragma clang diagnostic ignored "-Wmissing-prototypes"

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
#ifdef USE_SEG
    float2 segCoord [[user(segCoord)]];
#endif
};

static inline __attribute__((always_inline))
float4 textureFromInput(texture2d<float> u_FBOTexture, sampler u_FBOTextureSmplr, thread float2& texCoord)
{
    #if defined(AE_FRAMEBUFFER_FETCH)
        float4 result = u_FBOTexture.sample(u_FBOTextureSmplr, texCoord);
    #else
        float4 result = u_FBOTexture.sample(u_FBOTextureSmplr, texCoord);
    #endif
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
        bool _162 = overcol.x > 1.0;
        bool _170;
        if (!_162)
        {
            _170 = overcol.y > 1.0;
        }
        else
        {
            _170 = _162;
        }
        bool _178;
        if (!_170)
        {
            _178 = overcol.z > 1.0;
        }
        else
        {
            _178 = _170;
        }
        if (_178)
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
float3 ApplyBlendModeColor(thread const float3& base, thread const float3& blend, thread const float& opacity)
{
    float3 ret = blend;
    float3 param = base;
    float3 param_1 = blend;
    float param_2 = opacity;
    ret = BlendColor(param, param_1, param_2);
    return ret;
}

static inline __attribute__((always_inline))
float3 BlendMultiply(thread const float3& base, thread const float3& blend)
{
    return base * blend;
}

static inline __attribute__((always_inline))
float3 BlendMultiply(thread const float3& base, thread const float3& blend, thread const float& opacity)
{
    float3 param = base;
    float3 param_1 = blend;
    return (BlendMultiply(param, param_1) * opacity) + (base * (1.0 - opacity));
}

static inline __attribute__((always_inline))
float3 ApplyBlendModeMultiply(thread const float3& base, thread const float3& blend, thread const float& opacity)
{
    float3 ret = blend;
    float3 param = base;
    float3 param_1 = blend;
    float param_2 = opacity;
    ret = BlendMultiply(param, param_1, param_2);
    return ret;
}

static inline __attribute__((always_inline))
float3 BlendScreen(thread const float3& base, thread const float3& blend)
{
    return float3(1.0) - ((float3(1.0) - base) * (float3(1.0) - blend));
}

static inline __attribute__((always_inline))
float3 BlendScreen(thread const float3& base, thread const float3& blend, thread const float& opacity)
{
    float3 param = base;
    float3 param_1 = blend;
    return (BlendScreen(param, param_1) * opacity) + (base * (1.0 - opacity));
}

static inline __attribute__((always_inline))
float3 ApplyBlendModeScreen(thread const float3& base, thread const float3& blend, thread const float& opacity)
{
    float3 ret = blend;
    float3 param = base;
    float3 param_1 = blend;
    float param_2 = opacity;
    ret = BlendScreen(param, param_1, param_2);
    return ret;
}

fragment main0_out main0(main0_in in [[stage_in]], constant buffer_t& buffer, texture2d<float> u_FBOTexture [[texture(0)]], texture2d<float> blendmodeColorTexture [[texture(1)]], texture2d<float> blendmodeMultiplyTexture [[texture(2)]], texture2d<float> blendmodeScreenTexture [[texture(3)]]
#ifdef USE_SEG
    , texture2d<float> segMaskTexture [[texture(4)]]
#endif
    , sampler u_FBOTextureSmplr [[sampler(0)]], sampler blendmodeColorTextureSmplr [[sampler(1)]], sampler blendmodeMultiplyTextureSmplr [[sampler(2)]], sampler blendmodeScreenTextureSmplr [[sampler(3)]]
#ifdef USE_SEG
    , sampler segMaskTextureSmplr [[sampler(4)]]
#endif
    )
{
    main0_out out = {};
    float4 src = textureFromInput(u_FBOTexture, u_FBOTextureSmplr, in.texCoord);
    float nonZeroSrcAlpha = (step(0.0, -src.w) * 9.9999999747524270787835121154785e-07) + src.w;
    float3 srcColor = fast::clamp(src.xyz / float3(nonZeroSrcAlpha), float3(0.0), float3(1.0));
    float3 blendColor = srcColor;

#ifdef AMAZING_USE_BLENDMODE_COLOR_TEXTURE
    float4 color_sucai = blendmodeColorTexture.sample(blendmodeColorTextureSmplr, in.sucaiTexCoord) * fast::clamp(buffer.intensity * buffer.opacity, 0.0, 1.0);
    float nonZeroColorSucaiAlpha = (step(0.0, -color_sucai.w) * 9.9999999747524270787835121154785e-07) + color_sucai.w;
    float3 param = blendColor;
    float3 param_1 = fast::clamp(color_sucai.xyz / float3(nonZeroColorSucaiAlpha), float3(0.0), float3(1.0));
    float param_2 = 1.0;
    float3 _294 = ApplyBlendModeColor(param, param_1, param_2);
    color_sucai.x = _294.x;
    color_sucai.y = _294.y;
    color_sucai.z = _294.z;
    blendColor = mix(blendColor, color_sucai.xyz, float3(color_sucai.w));

#endif

#ifdef AMAZING_USE_BLENDMODE_MUTIPLAY_TEXTURE
    float4 multiply_sucai = blendmodeMultiplyTexture.sample(blendmodeMultiplyTextureSmplr, in.sucaiTexCoord) * fast::clamp(buffer.intensity * buffer.opacity, 0.0, 1.0);
    float nonZeroMultiplySucaiAlpha = (step(0.0, -multiply_sucai.w) * 9.9999999747524270787835121154785e-07) + multiply_sucai.w;
    float3 param_3 = blendColor;
    float3 param_4 = fast::clamp(multiply_sucai.xyz / float3(nonZeroMultiplySucaiAlpha), float3(0.0), float3(1.0));
    float param_5 = 1.0;
    float3 _339 = ApplyBlendModeMultiply(param_3, param_4, param_5);
    multiply_sucai.x = _339.x;
    multiply_sucai.y = _339.y;
    multiply_sucai.z = _339.z;
    blendColor = mix(blendColor, multiply_sucai.xyz, float3(multiply_sucai.w));

#endif

#ifdef AMAZING_USE_BLENDMODE_SCREEN_TEXTURE
    float4 screen_sucai = blendmodeScreenTexture.sample(blendmodeScreenTextureSmplr, in.sucaiTexCoord) * fast::clamp(buffer.intensity * buffer.opacity, 0.0, 1.0);
    float nonZeroScreenSucaiAlpha = (step(0.0, -screen_sucai.w) * 9.9999999747524270787835121154785e-07) + screen_sucai.w;
    float3 param_6 = blendColor;
    float3 param_7 = fast::clamp(screen_sucai.xyz / float3(nonZeroScreenSucaiAlpha), float3(0.0), float3(1.0));
    float param_8 = 1.0;
    float3 _384 = ApplyBlendModeScreen(param_6, param_7, param_8);
    screen_sucai.x = _384.x;
    screen_sucai.y = _384.y;
    screen_sucai.z = _384.z;
    blendColor = mix(blendColor, screen_sucai.xyz, float3(screen_sucai.w));

#endif

#ifdef USE_SEG
    float seg_opacity = segMaskTexture.sample(segMaskTextureSmplr, in.segCoord).x;
    if (any(fast::clamp(in.segCoord, float2(0.0), float2(1.0)) != in.segCoord))
    {
        seg_opacity = 1.0;
    }
    blendColor = mix(srcColor, blendColor, float3(seg_opacity));

#endif
    out.gl_FragColor = float4(blendColor, 1.0) * src.w;
    return out;
}
