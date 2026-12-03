#pragma clang diagnostic ignored "-Wmissing-prototypes"

#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

struct buffer_t
{
    float intensity;
    float opacity;
#ifdef AMAZING_USE_CUSTOM_COLOR
    float3 customColor;
#endif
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

#if defined(AE_FRAMEBUFFER_FETCH)
static inline __attribute__((always_inline))
float4 textureFromInput(thread const float4& lastFragData)
{
    return lastFragData;
}
#else
static inline __attribute__((always_inline))
float4 textureFromInput(texture2d<float> u_FBOTexture, sampler u_FBOTextureSmplr, thread float2& texCoord)
{
    float4 result = u_FBOTexture.sample(u_FBOTextureSmplr, texCoord);
    return result;
}
#endif

#if defined(AMAZING_USE_BLENDMODE_MUTIPLAY) || defined(AMAZING_USE_BLENDMODE_MUTIPLAY_FORREFLECT)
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

#endif

#if defined(AMAZING_USE_BLENDMODE_OVERLAY) || defined(AMAZING_USE_BLENDMODE_OVERLAY_FORREFLECT)
static inline __attribute__((always_inline))
float BlendOverlay(thread const float& base, thread const float& blend)
{
    float _207;
    if (base < 0.5)
    {
        _207 = (2.0 * base) * blend;
    }
    else
    {
        _207 = 1.0 - ((2.0 * (1.0 - base)) * (1.0 - blend));
    }
    return _207;
}

static inline __attribute__((always_inline))
float3 BlendOverlay(thread const float3& base, thread const float3& blend)
{
    float param = base.x;
    float param_1 = blend.x;
    float param_2 = base.y;
    float param_3 = blend.y;
    float param_4 = base.z;
    float param_5 = blend.z;
    return float3(BlendOverlay(param, param_1), BlendOverlay(param_2, param_3), BlendOverlay(param_4, param_5));
}

static inline __attribute__((always_inline))
float3 BlendOverlay(thread const float3& base, thread const float3& blend, thread const float& opacity)
{
    float3 param = base;
    float3 param_1 = blend;
    return (BlendOverlay(param, param_1) * opacity) + (base * (1.0 - opacity));
}

#endif

#if defined(AMAZING_USE_BLENDMODE_ADD) || defined(AMAZING_USE_BLENDMODE_ADD_FORREFLECT)
static inline __attribute__((always_inline))
float3 BlendAdd(thread const float3& base, thread const float3& blend)
{
    return fast::min(base + blend, float3(1.0));
}

static inline __attribute__((always_inline))
float3 BlendAdd(thread const float3& base, thread const float3& blend, thread const float& opacity)
{
    float3 param = base;
    float3 param_1 = blend;
    return (BlendAdd(param, param_1) * opacity) + (base * (1.0 - opacity));
}

#endif

#if defined(AMAZING_USE_BLENDMODE_SCREEN) || defined(AMAZING_USE_BLENDMODE_SCREEN_FORREFLECT)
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

#endif

#if defined(AMAZING_USE_BLENDMODE_SOFTLIGHT) || defined(AMAZING_USE_BLENDMODE_SOFTLIGHT_FORREFLECT)
static inline __attribute__((always_inline))
float BlendSoftLight(thread const float& base, thread const float& blend)
{
    float _313;
    if (blend < 0.5)
    {
        _313 = ((2.0 * base) * blend) + ((base * base) * (1.0 - (2.0 * blend)));
    }
    else
    {
        _313 = (sqrt(base) * ((2.0 * blend) - 1.0)) + ((2.0 * base) * (1.0 - blend));
    }
    return _313;
}

static inline __attribute__((always_inline))
float3 BlendSoftLight(thread const float3& base, thread const float3& blend)
{
    float param = base.x;
    float param_1 = blend.x;
    float param_2 = base.y;
    float param_3 = blend.y;
    float param_4 = base.z;
    float param_5 = blend.z;
    return float3(BlendSoftLight(param, param_1), BlendSoftLight(param_2, param_3), BlendSoftLight(param_4, param_5));
}

static inline __attribute__((always_inline))
float3 BlendSoftLight(thread const float3& base, thread const float3& blend, thread const float& opacity)
{
    float3 param = base;
    float3 param_1 = blend;
    return (BlendSoftLight(param, param_1) * opacity) + (base * (1.0 - opacity));
}

#endif

#if defined(AMAZING_USE_BLENDMODE_AVERAGE) || defined(AMAZING_USE_BLENDMODE_AVERAGE_FORREFLECT)
static inline __attribute__((always_inline))
float3 BlendAverage(thread const float3& base, thread const float3& blend)
{
    return (base + blend) / float3(2.0);
}

static inline __attribute__((always_inline))
float3 BlendAverage(thread const float3& base, thread const float3& blend, thread const float& opacity)
{
    float3 param = base;
    float3 param_1 = blend;
    return (BlendAverage(param, param_1) * opacity) + (base * (1.0 - opacity));
}

#endif

#if defined(AMAZING_USE_BLENDMODE_COLORBURN) || defined(AMAZING_USE_BLENDMODE_COLORBURN_FORREFLECT)
static inline __attribute__((always_inline))
float BlendColorBurn(thread const float& base, thread const float& blend)
{
    float _406;
    if (blend == 0.0)
    {
        _406 = blend;
    }
    else
    {
        _406 = fast::max(1.0 - ((1.0 - base) / blend), 0.0);
    }
    return _406;
}

static inline __attribute__((always_inline))
float3 BlendColorBurn(thread const float3& base, thread const float3& blend)
{
    float param = base.x;
    float param_1 = blend.x;
    float param_2 = base.y;
    float param_3 = blend.y;
    float param_4 = base.z;
    float param_5 = blend.z;
    return float3(BlendColorBurn(param, param_1), BlendColorBurn(param_2, param_3), BlendColorBurn(param_4, param_5));
}

static inline __attribute__((always_inline))
float3 BlendColorBurn(thread const float3& base, thread const float3& blend, thread const float& opacity)
{
    float3 param = base;
    float3 param_1 = blend;
    return (BlendColorBurn(param, param_1) * opacity) + (base * (1.0 - opacity));
}

#endif

#if defined(AMAZING_USE_BLENDMODE_COLORDODGE) || defined(AMAZING_USE_BLENDMODE_COLORDODGE_FORREFLECT)
static inline __attribute__((always_inline))
float BlendColorDodge(thread const float& base, thread const float& blend)
{
    float _460;
    if (blend == 1.0)
    {
        _460 = blend;
    }
    else
    {
        _460 = fast::min(base / (1.0 - blend), 1.0);
    }
    return _460;
}

static inline __attribute__((always_inline))
float3 BlendColorDodge(thread const float3& base, thread const float3& blend)
{
    float param = base.x;
    float param_1 = blend.x;
    float param_2 = base.y;
    float param_3 = blend.y;
    float param_4 = base.z;
    float param_5 = blend.z;
    return float3(BlendColorDodge(param, param_1), BlendColorDodge(param_2, param_3), BlendColorDodge(param_4, param_5));
}

static inline __attribute__((always_inline))
float3 BlendColorDodge(thread const float3& base, thread const float3& blend, thread const float& opacity)
{
    float3 param = base;
    float3 param_1 = blend;
    return (BlendColorDodge(param, param_1) * opacity) + (base * (1.0 - opacity));
}

#endif

#if defined(AMAZING_USE_BLENDMODE_DARKEN) || defined(AMAZING_USE_BLENDMODE_DARKEN_FORREFLECT)
static inline __attribute__((always_inline))
float BlendDarken(thread const float& base, thread const float& blend)
{
    return fast::min(blend, base);
}

static inline __attribute__((always_inline))
float3 BlendDarken(thread const float3& base, thread const float3& blend)
{
    float param = base.x;
    float param_1 = blend.x;
    float param_2 = base.y;
    float param_3 = blend.y;
    float param_4 = base.z;
    float param_5 = blend.z;
    return float3(BlendDarken(param, param_1), BlendDarken(param_2, param_3), BlendDarken(param_4, param_5));
}

static inline __attribute__((always_inline))
float3 BlendDarken(thread const float3& base, thread const float3& blend, thread const float& opacity)
{
    float3 param = base;
    float3 param_1 = blend;
    return (BlendDarken(param, param_1) * opacity) + (base * (1.0 - opacity));
}

#endif

#if defined(AMAZING_USE_BLENDMODE_DIFFERENCE) || defined(AMAZING_USE_BLENDMODE_DIFFERENCE_FORREFLECT)
static inline __attribute__((always_inline))
float3 BlendDifference(thread const float3& base, thread const float3& blend)
{
    return abs(base - blend);
}

static inline __attribute__((always_inline))
float3 BlendDifference(thread const float3& base, thread const float3& blend, thread const float& opacity)
{
    float3 param = base;
    float3 param_1 = blend;
    return (BlendDifference(param, param_1) * opacity) + (base * (1.0 - opacity));
}

#endif

#if defined(AMAZING_USE_BLENDMODE_EXCLUSION) || defined(AMAZING_USE_BLENDMODE_EXCLUSION_FORREFLECT)
static inline __attribute__((always_inline))
float3 BlendExclusion(thread const float3& base, thread const float3& blend)
{
    return (base + blend) - ((base * 2.0) * blend);
}

static inline __attribute__((always_inline))
float3 BlendExclusion(thread const float3& base, thread const float3& blend, thread const float& opacity)
{
    float3 param = base;
    float3 param_1 = blend;
    return (BlendExclusion(param, param_1) * opacity) + (base * (1.0 - opacity));
}

#endif

#if defined(AMAZING_USE_BLENDMODE_LIGHTEN) || defined(AMAZING_USE_BLENDMODE_LIGHTEN_FORREFLECT)
static inline __attribute__((always_inline))
float BlendLighten(thread const float& base, thread const float& blend)
{
    return fast::max(blend, base);
}

static inline __attribute__((always_inline))
float3 BlendLighten(thread const float3& base, thread const float3& blend)
{
    float param = base.x;
    float param_1 = blend.x;
    float param_2 = base.y;
    float param_3 = blend.y;
    float param_4 = base.z;
    float param_5 = blend.z;
    return float3(BlendLighten(param, param_1), BlendLighten(param_2, param_3), BlendLighten(param_4, param_5));
}

static inline __attribute__((always_inline))
float3 BlendLighten(thread const float3& base, thread const float3& blend, thread const float& opacity)
{
    float3 param = base;
    float3 param_1 = blend;
    return (BlendLighten(param, param_1) * opacity) + (base * (1.0 - opacity));
}

#endif

#if defined(AMAZING_USE_BLENDMODE_LINEARDODGE) || defined(AMAZING_USE_BLENDMODE_LINEARDODGE_FORREFLECT)
static inline __attribute__((always_inline))
float3 BlendLinearDodge(thread const float3& base, thread const float3& blend)
{
    return fast::min(base + blend, float3(1.0));
}

static inline __attribute__((always_inline))
float3 BlendLinearDodge(thread const float3& base, thread const float3& blend, thread const float& opacity)
{
    float3 param = base;
    float3 param_1 = blend;
    return (BlendLinearDodge(param, param_1) * opacity) + (base * (1.0 - opacity));
}

#endif

static inline __attribute__((always_inline))
float3 ApplyBlendMode(thread const float3& base, thread const float3& blend, thread const float& opacity)
{
    float3 ret = blend;
#ifdef AMAZING_USE_BLENDMODE_MUTIPLAY
    float3 param = base;
    float3 param_1 = blend;
    float param_2 = opacity;
    ret = BlendMultiply(param, param_1, param_2);
#endif
#ifdef AMAZING_USE_BLENDMODE_OVERLAY
    float3 param_3 = base;
    float3 param_4 = blend;
    float param_5 = opacity;
    ret = BlendOverlay(param_3, param_4, param_5);
#endif
#ifdef AMAZING_USE_BLENDMODE_ADD
    float3 param_6 = base;
    float3 param_7 = blend;
    float param_8 = opacity;
    ret = BlendAdd(param_6, param_7, param_8);
#endif
#ifdef AMAZING_USE_BLENDMODE_SCREEN
    float3 param_9 = base;
    float3 param_10 = blend;
    float param_11 = opacity;
    ret = BlendScreen(param_9, param_10, param_11);
#endif
#ifdef AMAZING_USE_BLENDMODE_SOFTLIGHT
    float3 param_12 = base;
    float3 param_13 = blend;
    float param_14 = opacity;
    ret = BlendSoftLight(param_12, param_13, param_14);
#endif
#ifdef AMAZING_USE_BLENDMODE_AVERAGE
    float3 param_15 = base;
    float3 param_16 = blend;
    float param_17 = opacity;
    ret = BlendAverage(param_15, param_16, param_17);
#endif
#ifdef AMAZING_USE_BLENDMODE_COLORBURN
    float3 param_18 = base;
    float3 param_19 = blend;
    float param_20 = opacity;
    ret = BlendColorBurn(param_18, param_19, param_20);
#endif
#ifdef AMAZING_USE_BLENDMODE_COLORDODGE
    float3 param_21 = base;
    float3 param_22 = blend;
    float param_23 = opacity;
    ret = BlendColorDodge(param_21, param_22, param_23);
#endif
#ifdef AMAZING_USE_BLENDMODE_DARKEN
    float3 param_24 = base;
    float3 param_25 = blend;
    float param_26 = opacity;
    ret = BlendDarken(param_24, param_25, param_26);
#endif
#ifdef AMAZING_USE_BLENDMODE_DIFFERENCE
    float3 param_27 = base;
    float3 param_28 = blend;
    float param_29 = opacity;
    ret = BlendDifference(param_27, param_28, param_29);
#endif
#ifdef AMAZING_USE_BLENDMODE_EXCLUSION
    float3 param_30 = base;
    float3 param_31 = blend;
    float param_32 = opacity;
    ret = BlendExclusion(param_30, param_31, param_32);
#endif
#ifdef AMAZING_USE_BLENDMODE_LIGHTEN
    float3 param_33 = base;
    float3 param_34 = blend;
    float param_35 = opacity;
    ret = BlendLighten(param_33, param_34, param_35);
#endif
#ifdef AMAZING_USE_BLENDMODE_LINEARDODGE
    float3 param_36 = base;
    float3 param_37 = blend;
    float param_38 = opacity;
    ret = BlendLinearDodge(param_36, param_37, param_38);
#endif
    return ret;
}

static inline __attribute__((always_inline))
float3 ApplyReflectBlendMode(thread const float3& base, thread const float3& blend, thread const float& opacity)
{
    float3 ret = blend;
#ifdef AMAZING_USE_BLENDMODE_MUTIPLAY_FORREFLECT
    float3 param = base;
    float3 param_1 = blend;
    float param_2 = opacity;
    ret = BlendMultiply(param, param_1, param_2);
#endif
#ifdef AMAZING_USE_BLENDMODE_OVERLAY_FORREFLECT
    float3 param_3 = base;
    float3 param_4 = blend;
    float param_5 = opacity;
    ret = BlendOverlay(param_3, param_4, param_5);
#endif
#ifdef AMAZING_USE_BLENDMODE_ADD_FORREFLECT
    float3 param_6 = base;
    float3 param_7 = blend;
    float param_8 = opacity;
    ret = BlendAdd(param_6, param_7, param_8);
#endif
#ifdef AMAZING_USE_BLENDMODE_SCREEN_FORREFLECT
    float3 param_9 = base;
    float3 param_10 = blend;
    float param_11 = opacity;
    ret = BlendScreen(param_9, param_10, param_11);
#endif
#ifdef AMAZING_USE_BLENDMODE_SOFTLIGHT_FORREFLECT
    float3 param_12 = base;
    float3 param_13 = blend;
    float param_14 = opacity;
    ret = BlendSoftLight(param_12, param_13, param_14);
#endif
#ifdef AMAZING_USE_BLENDMODE_AVERAGE_FORREFLECT
    float3 param_15 = base;
    float3 param_16 = blend;
    float param_17 = opacity;
    ret = BlendAverage(param_15, param_16, param_17);
#endif
#ifdef AMAZING_USE_BLENDMODE_COLORBURN_FORREFLECT
    float3 param_18 = base;
    float3 param_19 = blend;
    float param_20 = opacity;
    ret = BlendColorBurn(param_18, param_19, param_20);
#endif
#ifdef AMAZING_USE_BLENDMODE_COLORDODGE_FORREFLECT
    float3 param_21 = base;
    float3 param_22 = blend;
    float param_23 = opacity;
    ret = BlendColorDodge(param_21, param_22, param_23);
#endif
#ifdef AMAZING_USE_BLENDMODE_DARKEN_FORREFLECT
    float3 param_24 = base;
    float3 param_25 = blend;
    float param_26 = opacity;
    ret = BlendDarken(param_24, param_25, param_26);
#endif
#ifdef AMAZING_USE_BLENDMODE_DIFFERENCE_FORREFLECT
    float3 param_27 = base;
    float3 param_28 = blend;
    float param_29 = opacity;
    ret = BlendDifference(param_27, param_28, param_29);
#endif
#ifdef AMAZING_USE_BLENDMODE_EXCLUSION_FORREFLECT
    float3 param_30 = base;
    float3 param_31 = blend;
    float param_32 = opacity;
    ret = BlendExclusion(param_30, param_31, param_32);
#endif
#ifdef AMAZING_USE_BLENDMODE_LIGHTEN_FORREFLECT
    float3 param_33 = base;
    float3 param_34 = blend;
    float param_35 = opacity;
    ret = BlendLighten(param_33, param_34, param_35);
#endif
#ifdef AMAZING_USE_BLENDMODE_LINEARDODGE_FORREFLECT
    float3 param_36 = base;
    float3 param_37 = blend;
    float param_38 = opacity;
    ret = BlendLinearDodge(param_36, param_37, param_38);
#endif
    return ret;
}

fragment main0_out main0(main0_in in [[stage_in]], constant buffer_t& buffer
    , texture2d<float> u_FBOTexture [[texture(0)]], texture2d<float> sucaiImageTexture [[texture(1)]], texture2d<float> reflectImageTexture [[texture(2)]]
#ifdef USE_SEG
    , texture2d<float> segMaskTexture [[texture(3)]]
#endif
    , sampler u_FBOTextureSmplr [[sampler(0)]], sampler sucaiImageTextureSmplr [[sampler(1)]], sampler reflectImageTextureSmplr [[sampler(2)]]
#ifdef USE_SEG
    , sampler segMaskTextureSmplr [[sampler(3)]]
#endif
#if defined(AE_FRAMEBUFFER_FETCH)
    , float4 lastFragData [[color(0)]]
#endif
)
{
    main0_out out = {};
#if defined(AE_FRAMEBUFFER_FETCH)
    float4 src = textureFromInput(lastFragData);
#else
    float4 src = textureFromInput(u_FBOTexture, u_FBOTextureSmplr, in.texCoord);
#endif
    float nonZeroSrcAlpha = (step(0.0, -src.w) * 9.9999999747524270787835121154785e-07) + src.w;
    float3 srcColor = fast::clamp(src.xyz / float3(nonZeroSrcAlpha), float3(0.0), float3(1.0));
    float3 blendColor = srcColor;
#ifdef AMAZING_USE_SUCAI
    float4 sucai = sucaiImageTexture.sample(sucaiImageTextureSmplr, in.sucaiTexCoord) * fast::clamp(buffer.intensity * buffer.opacity, 0.0, 1.0);
#ifdef AMAZING_USE_CUSTOM_COLOR
    float _895 = sucai.w;
    float3 _896 = buffer.customColor * _895;
    sucai.x = _896.x;
    sucai.y = _896.y;
    sucai.z = _896.z;
#endif
    float nonZeroSucaiAlpha = (step(0.0, -sucai.w) * 9.9999999747524270787835121154785e-07) + sucai.w;
    float3 param = blendColor;
    float3 param_1 = fast::clamp(sucai.xyz / float3(nonZeroSucaiAlpha), float3(0.0), float3(1.0));
    float param_2 = 1.0;
    float3 _924 = ApplyBlendMode(param, param_1, param_2);
    sucai.x = _924.x;
    sucai.y = _924.y;
    sucai.z = _924.z;
    blendColor = mix(blendColor, sucai.xyz, float3(sucai.w));
#endif
#ifdef AMAZING_USE_REFLECT
    float4 _reflect = reflectImageTexture.sample(reflectImageTextureSmplr, in.sucaiTexCoord) * fast::clamp(buffer.intensity * buffer.opacity, 0.0, 1.0);
    float nonZeroReflectAlpha = (step(0.0, -_reflect.w) * 9.9999999747524270787835121154785e-07) + _reflect.w;
    float3 param_3 = blendColor;
    float3 param_4 = fast::clamp(_reflect.xyz / float3(nonZeroReflectAlpha), float3(0.0), float3(1.0));
    float param_5 = 1.0;
    float3 _969 = ApplyReflectBlendMode(param_3, param_4, param_5);
    _reflect.x = _969.x;
    _reflect.y = _969.y;
    _reflect.z = _969.z;
    blendColor = mix(blendColor, _reflect.xyz, float3(_reflect.w));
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
