#pragma clang diagnostic ignored "-Wmissing-prototypes"

#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

struct buffer_t
{
    float uHighlightNormalInt;
    float3 uHighlightDir;
    float uHighlightRoughness;
    float uHighlightMetallic;
    float4 uHighlightColor;
    float uSequinNormalInt;
    float uSequinRoughness;
    float uUpperEnvNormalInt;
    float uUpperEnvRotate;
    float uUpperEnvExposure;
    float uLowerEnvNormalInt;
    float uLowerEnvRotate;
    float uLowerEnvExposure;
#ifdef AE_FACESEG_ENABLE
    float uFaceSegDetected;
#endif
#ifdef AE_TEETHSEG_ENABLE
    float uTeethSegDetected;
#endif
    float u_enableMask;
    float uMaskOpacity;
    float3 uMaskColor;
    float3 u_WorldSpaceCameraPos;
    float4x4 uModel;
    float u_enableSequin;
    float4 uSequinColor;
    float uSequinMetallic;
    float3 uSequinPos;
    float uSequinOpacity;
    float u_enableHighlight;
    float uHighlightOpacity;
    float u_enableLip;
    float uLipOpacity;
    float uOpacity;
};

struct main0_out
{
    float4 gl_FragColor [[color(0)]];
};

struct main0_in
{
    float3 pos0 [[user(pos0)]];
    float2 uv0 [[user(uv0)]];
    float2 uv1 [[user(uv1)]];
    float3 normal0 [[user(normal0)]];
#ifdef AE_FACESEG_ENABLE
    float2 faceUV [[user(faceUV)]];
#endif
#ifdef AE_TEETHSEG_ENABLE
    float2 teethUV [[user(teethUV)]];
#endif
};

static inline __attribute__((always_inline))
float4 TextureFromFBO(thread const float2& uv, texture2d<float> u_FBOTexture, sampler u_FBOTextureSmplr)
{
    float4 result = u_FBOTexture.sample(u_FBOTextureSmplr, uv);
    return result;
}

#if defined(AE_HIGHLIGHT_BLENDMODE_SCREEN) || defined(AE_SEQUIN_BLENDMODE_SCREEN) || defined(AE_MASK_BLENDMODE_SCREEN) || defined(AE_LIP_BLENDMODE_SCREEN)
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

#if defined(AE_HIGHLIGHT_BLENDMODE_ADD) || defined(AE_SEQUIN_BLENDMODE_ADD) || defined(AE_MASK_BLENDMODE_ADD) || defined(AE_LIP_BLENDMODE_ADD)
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

#if defined(AE_HIGHLIGHT_BLENDMODE_MULTIPLY) || defined(AE_SEQUIN_BLENDMODE_MULTIPLY) || defined(AE_MASK_BLENDMODE_MULTIPLY) || defined(AE_LIP_BLENDMODE_MULTIPLY)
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

#if defined(AE_HIGHLIGHT_BLENDMODE_OVERLAY) || defined(AE_SEQUIN_BLENDMODE_OVERLAY) || defined(AE_MASK_BLENDMODE_OVERLAY) || defined(AE_LIP_BLENDMODE_OVERLAY)
static inline __attribute__((always_inline))
float BlendOverlay(thread const float& base, thread const float& blend)
{
    float _366;
    if (base < 0.5)
    {
        _366 = (2.0 * base) * blend;
    }
    else
    {
        _366 = 1.0 - ((2.0 * (1.0 - base)) * (1.0 - blend));
    }
    return _366;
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

#if defined(AE_HIGHLIGHT_BLENDMODE_SOFTLIGHT) || defined(AE_SEQUIN_BLENDMODE_SOFTLIGHT) || defined(AE_MASK_BLENDMODE_SOFTLIGHT) || defined(AE_LIP_BLENDMODE_SOFTLIGHT)
static inline __attribute__((always_inline))
float BlendSoftLight(thread const float& base, thread const float& blend)
{
    float _429;
    if (blend < 0.5)
    {
        _429 = ((2.0 * base) * blend) + ((base * base) * (1.0 - (2.0 * blend)));
    }
    else
    {
        _429 = (sqrt(base) * ((2.0 * blend) - 1.0)) + ((2.0 * base) * (1.0 - blend));
    }
    return _429;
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

#if defined(AE_HIGHLIGHT_BLENDMODE_AVERAGE) || defined(AE_SEQUIN_BLENDMODE_AVERAGE) || defined(AE_MASK_BLENDMODE_AVERAGE) || defined(AE_LIP_BLENDMODE_AVERAGE)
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

#if defined(AE_HIGHLIGHT_BLENDMODE_COLORBURN) || defined(AE_SEQUIN_BLENDMODE_COLORBURN) || defined(AE_MASK_BLENDMODE_COLORBURN) || defined(AE_LIP_BLENDMODE_COLORBURN)
static inline __attribute__((always_inline))
float BlendColorBurn(thread const float& base, thread const float& blend)
{
    float _522;
    if (blend == 0.0)
    {
        _522 = blend;
    }
    else
    {
        _522 = fast::max(1.0 - ((1.0 - base) / blend), 0.0);
    }
    return _522;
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

#if defined(AE_HIGHLIGHT_BLENDMODE_COLORDODGE) || defined(AE_SEQUIN_BLENDMODE_COLORDODGE) || defined(AE_MASK_BLENDMODE_COLORDODGE) || defined(AE_LIP_BLENDMODE_COLORDODGE)
static inline __attribute__((always_inline))
float BlendColorDodge(thread const float& base, thread const float& blend)
{
    float _576;
    if (blend == 1.0)
    {
        _576 = blend;
    }
    else
    {
        _576 = fast::min(base / (1.0 - blend), 1.0);
    }
    return _576;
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

#if defined(AE_HIGHLIGHT_BLENDMODE_DARKEN) || defined(AE_SEQUIN_BLENDMODE_DARKEN) || defined(AE_MASK_BLENDMODE_DARKEN) || defined(AE_LIP_BLENDMODE_DARKEN)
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

#if defined(AE_HIGHLIGHT_BLENDMODE_DIFFERENCE) || defined(AE_SEQUIN_BLENDMODE_DIFFERENCE) || defined(AE_MASK_BLENDMODE_DIFFERENCE) || defined(AE_LIP_BLENDMODE_DIFFERENCE)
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

#if defined(AE_HIGHLIGHT_BLENDMODE_EXCLUSION) || defined(AE_SEQUIN_BLENDMODE_EXCLUSION) || defined(AE_MASK_BLENDMODE_EXCLUSION) || defined(AE_LIP_BLENDMODE_EXCLUSION)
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

#if defined(AE_HIGHLIGHT_BLENDMODE_LIGHTEN) || defined(AE_SEQUIN_BLENDMODE_LIGHTEN) || defined(AE_MASK_BLENDMODE_LIGHTEN) || defined(AE_LIP_BLENDMODE_LIGHTEN)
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

#if defined(AE_HIGHLIGHT_BLENDMODE_LINEARDODGE) || defined(AE_SEQUIN_BLENDMODE_LINEARDODGE) || defined(AE_MASK_BLENDMODE_LINEARDODGE) || defined(AE_LIP_BLENDMODE_LINEARDODGE)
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
float3 HighlightBlend(thread const float3& base, thread float3& blend, thread const float& alpha)
{
    blend = fast::clamp(blend, float3(0.0), float3(1.0));
    float3 color = mix(base, blend, float3(alpha));
#ifdef AE_HIGHLIGHT_BLENDMODE_SCREEN
    float3 param = base;
    float3 param_1 = blend;
    float param_2 = alpha;
    color = BlendScreen(param, param_1, param_2);
#endif
#ifdef AE_HIGHLIGHT_BLENDMODE_ADD
    float3 param_3 = base;
    float3 param_4 = blend;
    float param_5 = alpha;
    color = BlendAdd(param_3, param_4, param_5);
#endif
#ifdef AE_HIGHLIGHT_BLENDMODE_MULTIPLY
    float3 param_6 = base;
    float3 param_7 = blend;
    float param_8 = alpha;
    color = BlendMultiply(param_6, param_7, param_8);
#endif
#ifdef AE_HIGHLIGHT_BLENDMODE_OVERLAY
    float3 param_9 = base;
    float3 param_10 = blend;
    float param_11 = alpha;
    color = BlendOverlay(param_9, param_10, param_11);
#endif
#ifdef AE_HIGHLIGHT_BLENDMODE_SOFTLIGHT
    float3 param_12 = base;
    float3 param_13 = blend;
    float param_14 = alpha;
    color = BlendSoftLight(param_12, param_13, param_14);
#endif
#ifdef AE_HIGHLIGHT_BLENDMODE_AVERAGE
    float3 param_15 = base;
    float3 param_16 = blend;
    float param_17 = alpha;
    color = BlendAverage(param_15, param_16, param_17);
#endif
#ifdef AE_HIGHLIGHT_BLENDMODE_COLORBURN
    float3 param_18 = base;
    float3 param_19 = blend;
    float param_20 = alpha;
    color = BlendColorBurn(param_18, param_19, param_20);
#endif
#ifdef AE_HIGHLIGHT_BLENDMODE_COLORDODGE
    float3 param_21 = base;
    float3 param_22 = blend;
    float param_23 = alpha;
    color = BlendColorDodge(param_21, param_22, param_23);
#endif
#ifdef AE_HIGHLIGHT_BLENDMODE_DARKEN
    float3 param_24 = base;
    float3 param_25 = blend;
    float param_26 = alpha;
    color = BlendDarken(param_24, param_25, param_26);
#endif
#ifdef AE_HIGHLIGHT_BLENDMODE_DIFFERENCE
    float3 param_27 = base;
    float3 param_28 = blend;
    float param_29 = alpha;
    color = BlendDifference(param_27, param_28, param_29);
#endif
#ifdef AE_HIGHLIGHT_BLENDMODE_EXCLUSION
    float3 param_30 = base;
    float3 param_31 = blend;
    float param_32 = alpha;
    color = BlendExclusion(param_30, param_31, param_32);
#endif
#ifdef AE_HIGHLIGHT_BLENDMODE_LIGHTEN
    float3 param_33 = base;
    float3 param_34 = blend;
    float param_35 = alpha;
    color = BlendLighten(param_33, param_34, param_35);
#endif
#ifdef AE_HIGHLIGHT_BLENDMODE_LINEARDODGE
    float3 param_36 = base;
    float3 param_37 = blend;
    float param_38 = alpha;
    color = BlendLinearDodge(param_36, param_37, param_38);
#endif
    return color;
}

static inline __attribute__((always_inline))
float3 SequinBlend(thread const float3& base, thread float3& blend, thread const float& alpha)
{
    blend = fast::clamp(blend, float3(0.0), float3(1.0));
    float3 color = mix(base, blend, float3(alpha));
#ifdef AE_SEQUIN_BLENDMODE_SCREEN
    float3 param = base;
    float3 param_1 = blend;
    float param_2 = alpha;
    color = BlendScreen(param, param_1, param_2);
#endif
#ifdef AE_SEQUIN_BLENDMODE_ADD
    float3 param_3 = base;
    float3 param_4 = blend;
    float param_5 = alpha;
    color = BlendAdd(param_3, param_4, param_5);
#endif
#ifdef AE_SEQUIN_BLENDMODE_MULTIPLY
    float3 param_6 = base;
    float3 param_7 = blend;
    float param_8 = alpha;
    color = BlendMultiply(param_6, param_7, param_8);
#endif
#ifdef AE_SEQUIN_BLENDMODE_OVERLAY
    float3 param_9 = base;
    float3 param_10 = blend;
    float param_11 = alpha;
    color = BlendOverlay(param_9, param_10, param_11);
#endif
#ifdef AE_SEQUIN_BLENDMODE_SOFTLIGHT
    float3 param_12 = base;
    float3 param_13 = blend;
    float param_14 = alpha;
    color = BlendSoftLight(param_12, param_13, param_14);
#endif
#ifdef AE_SEQUIN_BLENDMODE_AVERAGE
    float3 param_15 = base;
    float3 param_16 = blend;
    float param_17 = alpha;
    color = BlendAverage(param_15, param_16, param_17);
#endif
#ifdef AE_SEQUIN_BLENDMODE_COLORBURN
    float3 param_18 = base;
    float3 param_19 = blend;
    float param_20 = alpha;
    color = BlendColorBurn(param_18, param_19, param_20);
#endif
#ifdef AE_SEQUIN_BLENDMODE_COLORDODGE
    float3 param_21 = base;
    float3 param_22 = blend;
    float param_23 = alpha;
    color = BlendColorDodge(param_21, param_22, param_23);
#endif
#ifdef AE_SEQUIN_BLENDMODE_DARKEN
    float3 param_24 = base;
    float3 param_25 = blend;
    float param_26 = alpha;
    color = BlendDarken(param_24, param_25, param_26);
#endif
#ifdef AE_SEQUIN_BLENDMODE_DIFFERENCE
    float3 param_27 = base;
    float3 param_28 = blend;
    float param_29 = alpha;
    color = BlendDifference(param_27, param_28, param_29);
#endif
#ifdef AE_SEQUIN_BLENDMODE_EXCLUSION
    float3 param_30 = base;
    float3 param_31 = blend;
    float param_32 = alpha;
    color = BlendExclusion(param_30, param_31, param_32);
#endif
#ifdef AE_SEQUIN_BLENDMODE_LIGHTEN
    float3 param_33 = base;
    float3 param_34 = blend;
    float param_35 = alpha;
    color = BlendLighten(param_33, param_34, param_35);
#endif
#ifdef AE_SEQUIN_BLENDMODE_LINEARDODGE
    float3 param_36 = base;
    float3 param_37 = blend;
    float param_38 = alpha;
    color = BlendLinearDodge(param_36, param_37, param_38);
#endif
    return color;
}

static inline __attribute__((always_inline))
float3 MaskBlend(thread const float3& base, thread float3& blend, thread const float& alpha)
{
    blend = fast::clamp(blend, float3(0.0), float3(1.0));
    float3 color = mix(base, blend, float3(alpha));
#ifdef AE_MASK_BLENDMODE_SCREEN
    float3 param = base;
    float3 param_1 = blend;
    float param_2 = alpha;
    color = BlendScreen(param, param_1, param_2);
#endif
#ifdef AE_MASK_BLENDMODE_ADD
    float3 param_3 = base;
    float3 param_4 = blend;
    float param_5 = alpha;
    color = BlendAdd(param_3, param_4, param_5);
#endif
#ifdef AE_MASK_BLENDMODE_MULTIPLY
    float3 param_6 = base;
    float3 param_7 = blend;
    float param_8 = alpha;
    color = BlendMultiply(param_6, param_7, param_8);
#endif
#ifdef AE_MASK_BLENDMODE_OVERLAY
    float3 param_9 = base;
    float3 param_10 = blend;
    float param_11 = alpha;
    color = BlendOverlay(param_9, param_10, param_11);
#endif
#ifdef AE_MASK_BLENDMODE_SOFTLIGHT
    float3 param_12 = base;
    float3 param_13 = blend;
    float param_14 = alpha;
    color = BlendSoftLight(param_12, param_13, param_14);
#endif
#ifdef AE_MASK_BLENDMODE_AVERAGE
    float3 param_15 = base;
    float3 param_16 = blend;
    float param_17 = alpha;
    color = BlendAverage(param_15, param_16, param_17);
#endif
#ifdef AE_MASK_BLENDMODE_COLORBURN
    float3 param_18 = base;
    float3 param_19 = blend;
    float param_20 = alpha;
    color = BlendColorBurn(param_18, param_19, param_20);
#endif
#ifdef AE_MASK_BLENDMODE_COLORDODGE
    float3 param_21 = base;
    float3 param_22 = blend;
    float param_23 = alpha;
    color = BlendColorDodge(param_21, param_22, param_23);
#endif
#ifdef AE_MASK_BLENDMODE_DARKEN
    float3 param_24 = base;
    float3 param_25 = blend;
    float param_26 = alpha;
    color = BlendDarken(param_24, param_25, param_26);
#endif
#ifdef AE_MASK_BLENDMODE_DIFFERENCE
    float3 param_27 = base;
    float3 param_28 = blend;
    float param_29 = alpha;
    color = BlendDifference(param_27, param_28, param_29);
#endif
#ifdef AE_MASK_BLENDMODE_EXCLUSION
    float3 param_30 = base;
    float3 param_31 = blend;
    float param_32 = alpha;
    color = BlendExclusion(param_30, param_31, param_32);
#endif
#ifdef AE_MASK_BLENDMODE_LIGHTEN
    float3 param_33 = base;
    float3 param_34 = blend;
    float param_35 = alpha;
    color = BlendLighten(param_33, param_34, param_35);
#endif
#ifdef AE_MASK_BLENDMODE_LINEARDODGE
    float3 param_36 = base;
    float3 param_37 = blend;
    float param_38 = alpha;
    color = BlendLinearDodge(param_36, param_37, param_38);
#endif
    return color;
}

static inline __attribute__((always_inline))
float3 LipBlend(thread const float3& base, thread float3& blend, thread const float& alpha)
{
    blend = fast::clamp(blend, float3(0.0), float3(1.0));
    float3 color = (base * (1.0 - alpha)) + (blend * alpha);
#ifdef AE_LIP_BLENDMODE_SCREEN
    float3 param = base;
    float3 param_1 = blend;
    float param_2 = alpha;
    color = BlendScreen(param, param_1, param_2);
#endif
#ifdef AE_LIP_BLENDMODE_ADD
    float3 param_3 = base;
    float3 param_4 = blend;
    float param_5 = alpha;
    color = BlendAdd(param_3, param_4, param_5);
#endif
#ifdef AE_LIP_BLENDMODE_MULTIPLY
    float3 param_6 = base;
    float3 param_7 = blend;
    float param_8 = alpha;
    color = BlendMultiply(param_6, param_7, param_8);
#endif
#ifdef AE_LIP_BLENDMODE_OVERLAY
    float3 param_9 = base;
    float3 param_10 = blend;
    float param_11 = alpha;
    color = BlendOverlay(param_9, param_10, param_11);
#endif
#ifdef AE_LIP_BLENDMODE_SOFTLIGHT
    float3 param_12 = base;
    float3 param_13 = blend;
    float param_14 = alpha;
    color = BlendSoftLight(param_12, param_13, param_14);
#endif
#ifdef AE_LIP_BLENDMODE_AVERAGE
    float3 param_15 = base;
    float3 param_16 = blend;
    float param_17 = alpha;
    color = BlendAverage(param_15, param_16, param_17);
#endif
#ifdef AE_LIP_BLENDMODE_COLORBURN
    float3 param_18 = base;
    float3 param_19 = blend;
    float param_20 = alpha;
    color = BlendColorBurn(param_18, param_19, param_20);
#endif
#ifdef AE_LIP_BLENDMODE_COLORDODGE
    float3 param_21 = base;
    float3 param_22 = blend;
    float param_23 = alpha;
    color = BlendColorDodge(param_21, param_22, param_23);
#endif
#ifdef AE_LIP_BLENDMODE_DARKEN
    float3 param_24 = base;
    float3 param_25 = blend;
    float param_26 = alpha;
    color = BlendDarken(param_24, param_25, param_26);
#endif
#ifdef AE_LIP_BLENDMODE_DIFFERENCE
    float3 param_27 = base;
    float3 param_28 = blend;
    float param_29 = alpha;
    color = BlendDifference(param_27, param_28, param_29);
#endif
#ifdef AE_LIP_BLENDMODE_EXCLUSION
    float3 param_30 = base;
    float3 param_31 = blend;
    float param_32 = alpha;
    color = BlendExclusion(param_30, param_31, param_32);
#endif
#ifdef AE_LIP_BLENDMODE_LIGHTEN
    float3 param_33 = base;
    float3 param_34 = blend;
    float param_35 = alpha;
    color = BlendLighten(param_33, param_34, param_35);
#endif
#ifdef AE_LIP_BLENDMODE_LINEARDODGE
    float3 param_36 = base;
    float3 param_37 = blend;
    float param_38 = alpha;
    color = BlendLinearDodge(param_36, param_37, param_38);
#endif
    return color;
}

#ifdef AE_NORMALTEX_ENABLE
static inline __attribute__((always_inline))
float3x3 GetRotation(thread const float3& vecAft)
{
    float3 rotateAxis = fast::normalize(float3(-vecAft.y, vecAft.x, 0.0));
    float cosAngle = vecAft.z;
    float sinAngle = sin(acos(cosAngle));
    float3x3 rotate;
    rotate[0].x = cosAngle + (((1.0 - cosAngle) * rotateAxis.x) * rotateAxis.x);
    rotate[0].y = (((1.0 - cosAngle) * rotateAxis.x) * rotateAxis.y) - (sinAngle * rotateAxis.z);
    rotate[0].z = (((1.0 - cosAngle) * rotateAxis.x) * rotateAxis.z) + (sinAngle * rotateAxis.y);
    rotate[1].x = (((1.0 - cosAngle) * rotateAxis.x) * rotateAxis.y) + (sinAngle * rotateAxis.z);
    rotate[1].y = cosAngle + (((1.0 - cosAngle) * rotateAxis.y) * rotateAxis.y);
    rotate[1].z = (((1.0 - cosAngle) * rotateAxis.y) * rotateAxis.z) - (sinAngle * rotateAxis.x);
    rotate[2].x = (((1.0 - cosAngle) * rotateAxis.z) * rotateAxis.x) - (sinAngle * rotateAxis.y);
    rotate[2].y = (((1.0 - cosAngle) * rotateAxis.y) * rotateAxis.z) + (sinAngle * rotateAxis.x);
    rotate[2].z = cosAngle + (((1.0 - cosAngle) * rotateAxis.z) * rotateAxis.z);
    return rotate;
}

static inline __attribute__((always_inline))
float3 GetNormal(thread const float3& normalBase, thread const float3& normalTex, thread const float& normalInt)
{
    float3 param = normalBase;
    float3x3 rotate = GetRotation(param);
    return fast::normalize(mix(float3(0.0, 0.0, 1.0), normalTex, float3(normalInt)) * rotate);
}
#endif

static inline __attribute__((always_inline))
float3 GetFresnel(thread const float& hov, thread const float3& F0)
{
    float3 fresnel = F0 + ((float3(1.0) - F0) * pow(1.0 - hov, 5.0));
    return fresnel;
}

static inline __attribute__((always_inline))
float GetDGGX(thread const float& noh, thread const float& roughness)
{
    float r2 = roughness * roughness;
    float r4 = r2 * r2;
    float nhGGX = ((noh * noh) * (r4 - 1.0)) + 1.0;
    nhGGX = fast::max(nhGGX, 0.001000000047497451305389404296875);
    float D = r4 / ((3.1415927410125732421875 * nhGGX) * nhGGX);
    return D;
}

static inline __attribute__((always_inline))
float GetGSmith(thread const float& nov, thread const float& nol, thread const float& roughness)
{
    float r2 = roughness + 1.0;
    float r4 = (r2 * r2) / 8.0;
    float nvSmith = nov / (((nov * (1.0 - r4)) + r4) + 0.001000000047497451305389404296875);
    float nlSmith = nol / (((nol * (1.0 - r4)) + r4) + 0.001000000047497451305389404296875);
    float G = nvSmith * nlSmith;
    return G;
}

static inline __attribute__((always_inline))
float3 GetHighlightBRDF(thread const float3& normalBase, thread const float3& normalTex, thread const float3& view, thread const float3& albedo, constant float& uHighlightNormalInt, constant float3& uHighlightDir, constant float& uHighlightRoughness, constant float& uHighlightMetallic, constant float4& uHighlightColor)
{
#ifdef AE_NORMALTEX_ENABLE
    float3 param = normalBase;
    float3 param_1 = normalTex;
    float param_2 = uHighlightNormalInt;
    float3 normal = GetNormal(param, param_1, param_2);
#else
    float3 normal = normalBase;
#endif
    float3 light = fast::normalize(-uHighlightDir);
    float3 h = fast::normalize(light + view);

    float nov = fast::max(0.0, dot(normal, view));
    float nol = fast::max(0.0, dot(normal, light));
    float noh = fast::max(0.0, dot(normal, h));
    float hov = fast::max(0.0, dot(h, view));
    float param_3 = noh;
    float param_4 = uHighlightRoughness;
    float D = GetDGGX(param_3, param_4);
    float param_5 = nov;
    float param_6 = nol;
    float param_7 = uHighlightRoughness;
    float G = GetGSmith(param_5, param_6, param_7);
    float3 F0 = mix(float3(0.039999999105930328369140625), albedo, float3(uHighlightMetallic));
    float param_8 = hov;
    float3 param_9 = F0;
    float3 fresnel = GetFresnel(param_8, param_9);
    float3 ks = fresnel;
    float3 kd = (float3(1.0) - float3(uHighlightMetallic)) * (1.0 - uHighlightMetallic);
    float3 diffuse = ((albedo / float3(3.1415927410125732421875)) * nol) * kd;
    float3 specular = fresnel * (D * G);
    return (specular + diffuse) * uHighlightColor.xyz;
}

static inline __attribute__((always_inline))
float3 Square(thread const float3& v)
{
    return float3(v.x * v.x, v.y * v.y, v.z * v.z);
}

static inline __attribute__((always_inline))
float D_GGX(thread const float& roughness, thread const float& NoH)
{
    float a = roughness * roughness;
    float a2 = a * a;
    float d = (((NoH * a2) - NoH) * NoH) + 1.0;
    return a2 / ((3.1415927410125732421875 * d) * d);
}

static inline __attribute__((always_inline))
float Vis_Smith(thread const float& roughness, thread const float& NoV, thread const float& NoL)
{
    float a = roughness * roughness;
    float a2 = a * a;
    float Vis_SmithV = NoV + sqrt((NoV * (NoV - (NoV * a2))) + a2);
    float Vis_SmithL = NoL + sqrt((NoL * (NoL - (NoL * a2))) + a2);
    return 1.0 / (Vis_SmithV * Vis_SmithL);
}

static inline __attribute__((always_inline))
float3 F_Fresnel(thread const float3& specular, thread const float& VoH)
{
    float3 specularSqrt = sqrt(fast::clamp(float3(0.0), float3(0.9900000095367431640625), specular));
    float3 n = (float3(1.0) + specularSqrt) / (float3(1.0) - specularSqrt);
    float3 g = sqrt(((n * n) + float3(VoH * VoH)) - float3(1.0));
    float3 param = (g - float3(VoH)) / (g + float3(VoH));
    float3 param_1 = (((g + float3(VoH)) * VoH) - float3(1.0)) / (((g - float3(VoH)) * VoH) + float3(1.0));
    return (Square(param) * 0.5) * (float3(1.0) + Square(param_1));
}

static inline __attribute__((always_inline))
float3 GetSequinBRDF(thread const float3& normalBase, thread const float3& normalTex, thread const float3& light, thread const float3& specular, constant float& uSequinNormalInt, constant float& uSequinRoughness)
{
#ifdef AE_NORMALTEX_ENABLE
    float3 param = normalBase;
    float3 param_1 = normalTex;
    float param_2 = uSequinNormalInt;
    float3 normal = GetNormal(param, param_1, param_2);
#else
    float3 normal = normalBase;
#endif
    float3 view = normal;
    float3 h = fast::normalize(view + light);

    float VoH = dot(view, h);
    float NoV = dot(normal, view);
    float NoL = dot(normal, light);
    float NoH = dot(normal, h);
    float param_3 = uSequinRoughness;
    float param_4 = NoH;
    float D = D_GGX(param_3, param_4);
    float3 param_5 = specular;
    float param_6 = VoH;
    float3 F = F_Fresnel(param_5, param_6);
    float param_7 = uSequinRoughness;
    float param_8 = NoV;
    float param_9 = NoL;
    float V = Vis_Smith(param_7, param_8, param_9);
    return ((F * V) * D) * fast::clamp(dot(light, normal), 0.0, 1.0);
}

static inline __attribute__((always_inline))
float3 RGBtoHCV(thread const float3& rgb)
{
    float4 _1750;
    if (rgb.y < rgb.z)
    {
        _1750 = float4(rgb.zy, -1.0, 0.666666686534881591796875);
    }
    else
    {
        _1750 = float4(rgb.yz, 0.0, -0.3333333432674407958984375);
    }
    float4 p = _1750;
    float4 _1774;
    if (rgb.x < p.x)
    {
        _1774 = float4(p.xyw, rgb.x);
    }
    else
    {
        _1774 = float4(rgb.x, p.yzx);
    }
    float4 q = _1774;
    float c = q.x - fast::min(q.w, q.y);
    float h = abs(((q.w - q.y) / ((6.0 * c) + 1.0000000116860974230803549289703e-07)) + q.z);
    float v = q.x;
    return float3(h, c, v);
}

static inline __attribute__((always_inline))
float3 RGBToHSL(thread const float3& rgb)
{
    float3 param = rgb;
    float3 hcv = RGBtoHCV(param);
    float lum = hcv.z - (hcv.y * 0.5);
    float sat = hcv.y / ((1.0 - abs((2.0 * lum) - 1.0)) + 1.0000000116860974230803549289703e-07);
    return float3(hcv.x, sat, lum);
}

static inline __attribute__((always_inline))
float3 HUEtoRGB(thread const float& hue)
{
    float r = abs((6.0 * hue) - 3.0) - 1.0;
    float g = 2.0 - abs((6.0 * hue) - 2.0);
    float b = 2.0 - abs((6.0 * hue) - 4.0);
    return fast::clamp(float3(r, g, b), float3(0.0), float3(1.0));
}

static inline __attribute__((always_inline))
float3 HSLToRGB(thread const float3& hsl)
{
    float param = hsl.x;
    float3 rgb = HUEtoRGB(param);
    float c = (1.0 - abs((2.0 * hsl.z) - 1.0)) * hsl.y;
    rgb = ((rgb - float3(0.5)) * c) + float3(hsl.z);
    return rgb;
}

static inline __attribute__((always_inline))
float3 darkOpt(thread const float3& src, thread const float3& dst, thread const float& xth, thread const float& ymin)
{
    float3 param = src;
    float3 shsl = RGBToHSL(param);
    float3 param_1 = dst;
    float3 dhsl = RGBToHSL(param_1);
    float w = ymin + ((1.0 - ymin) * smoothstep(0.0, xth, shsl.z));
    float L = (shsl.z * (1.0 - w)) + (dhsl.z * w);
    float3 param_2 = float3(dhsl.x, dhsl.y, L);
    float3 dst2 = HSLToRGB(param_2);
    return dst2;
}

static inline __attribute__((always_inline))
float Atan2(thread const float& x, thread const float& y)
{
    float signx = (x < 0.0) ? (-1.0) : 1.0;
    return signx * acos(fast::clamp(y / length(float2(x, y)), -1.0, 1.0));
}

static inline __attribute__((always_inline))
float2 DirToPanoramicTexCoords(thread const float3& reflDir, thread const float& rotation)
{
    float param = reflDir.x;
    float param_1 = -reflDir.z;
    float2 uv;
    uv.x = Atan2(param, param_1) - 1.57079637050628662109375;
    uv.y = acos(reflDir.y);
    uv /= float2(6.283185482025146484375, 3.1415927410125732421875);
    uv.x += rotation;
    uv.x = fract((uv.x + floor(uv.x)) + 1.0);
    return uv;
}

static inline __attribute__((always_inline))
float3 IBLShading(thread const float3& normalBase, thread const float3& normalTex, thread const float3& viewDir, thread const float& envNormalInt, texture2d<float> envTexture, sampler envTextureSmplr, thread const float& rotation)
{
#ifdef AE_NORMALTEX_ENABLE
    float3 param = normalBase;
    float3 param_1 = normalTex;
    float param_2 = envNormalInt;
    float3 normal = GetNormal(param, param_1, param_2);
#else
    float3 normal = normalBase;
#endif
    float3 reflectDir = fast::normalize(reflect(-viewDir, normal));
    float3 param_3 = reflectDir;
    float param_4 = rotation;
    float2 uv = DirToPanoramicTexCoords(param_3, param_4);
    float3 radiance = envTexture.sample(envTextureSmplr, uv).xyz;
    return radiance;
}

static inline __attribute__((always_inline))
float3 GetLipEnvColor(thread const float3& normalBase, thread const float3& normalTex, thread const float3& viewDir, texture2d<float> uUpperEnvMask, sampler uUpperEnvMaskSmplr, thread float2& uv0, constant float& uUpperEnvNormalInt, texture2d<float> uUpperEnvTexture, sampler uUpperEnvTextureSmplr, constant float& uUpperEnvRotate, constant float& uUpperEnvExposure, texture2d<float> uLowerEnvMask, sampler uLowerEnvMaskSmplr, constant float& uLowerEnvNormalInt, texture2d<float> uLowerEnvTexture, sampler uLowerEnvTextureSmplr, constant float& uLowerEnvRotate, constant float& uLowerEnvExposure)
{
    float3 color = float3(0.0);
    float alpha = uUpperEnvMask.sample(uUpperEnvMaskSmplr, uv0).x;
    float3 param = normalBase;
    float3 param_1 = normalTex;
    float3 param_2 = viewDir;
    float param_3 = uUpperEnvNormalInt;
    float param_4 = uUpperEnvRotate;
    float3 envColor = IBLShading(param, param_1, param_2, param_3, uUpperEnvTexture, uUpperEnvTextureSmplr, param_4);
    envColor *= (alpha * uUpperEnvExposure);
    color += envColor;
    alpha = uLowerEnvMask.sample(uLowerEnvMaskSmplr, uv0).x;
    float3 param_5 = normalBase;
    float3 param_6 = normalTex;
    float3 param_7 = viewDir;
    float param_8 = uLowerEnvNormalInt;
    float param_9 = uLowerEnvRotate;
    envColor = IBLShading(param_5, param_6, param_7, param_8, uLowerEnvTexture, uLowerEnvTextureSmplr, param_9);
    envColor *= (alpha * uLowerEnvExposure);
    color += envColor;
    return color;
}

static inline __attribute__((always_inline))
float GetFaceSeg(texture2d<float> uFaceSeg, sampler uFaceSegSmplr, thread float2& faceUV, constant float& uFaceSegDetected, texture2d<float> uTeethSeg, sampler uTeethSegSmplr, thread float2& teethUV, constant float& uTeethSegDetected)
{
    float weight = 1.0;
#ifdef AE_FACESEG_ENABLE
    float4 maskFace = uFaceSeg.sample(uFaceSegSmplr, faceUV);
    float weightFace = maskFace.x;
    float uvFlagFace = 1.0 - step(0.100000001490116119384765625, faceUV.y);
    weightFace = fast::max(uvFlagFace, weightFace);
    uvFlagFace = step(0.0, faceUV.x);
    float uvFlagFace2 = 1.0 - step(1.0, faceUV.x);
    weightFace = (weightFace * uvFlagFace) * uvFlagFace2;
    weightFace = fast::max(weightFace, 1.0 - uFaceSegDetected);
    weight = fast::min(weight, weightFace);
#endif
#ifdef AE_TEETHSEG_ENABLE
    float4 maskTeeth = uTeethSeg.sample(uTeethSegSmplr, teethUV);
    float weightTeeth = maskTeeth.x;
    float uvFlagTeeth = step(0.0, teethUV.x);
    float uvFlagTeeth2 = 1.0 - step(1.0, teethUV.x);
    weightTeeth = 1.0 - ((weightTeeth * uvFlagTeeth) * uvFlagTeeth2);
    weightTeeth = fast::max(weightTeeth, 1.0 - uTeethSegDetected);
    weight = fast::min(weight, weightTeeth);
#endif
    return weight;
}

fragment main0_out main0(main0_in in [[stage_in]], constant buffer_t& buffer, texture2d<float> u_FBOTexture [[texture(0)]], texture2d<float> uUpperEnvMask [[texture(1)]], texture2d<float> uUpperEnvTexture [[texture(2)]], texture2d<float> uLowerEnvMask [[texture(3)]], texture2d<float> uLowerEnvTexture [[texture(4)]], texture2d<float> uFaceSeg [[texture(5)]], texture2d<float> uTeethSeg [[texture(6)]], texture2d<float> uMaskTexture [[texture(7)]], texture2d<float> uNormalTexture [[texture(8)]], texture2d<float> uSequinMask [[texture(9)]], texture2d<float> uHighlightMask [[texture(10)]], sampler u_FBOTextureSmplr [[sampler(0)]], sampler uUpperEnvMaskSmplr [[sampler(1)]], sampler uUpperEnvTextureSmplr [[sampler(2)]], sampler uLowerEnvMaskSmplr [[sampler(3)]], sampler uLowerEnvTextureSmplr [[sampler(4)]], sampler uFaceSegSmplr [[sampler(5)]], sampler uTeethSegSmplr [[sampler(6)]], sampler uMaskTextureSmplr [[sampler(7)]], sampler uNormalTextureSmplr [[sampler(8)]], sampler uSequinMaskSmplr [[sampler(9)]], sampler uHighlightMaskSmplr [[sampler(10)]])
{
    main0_out out = {};
    float2 param = in.uv1;
    float4 srcColor = TextureFromFBO(param, u_FBOTexture, u_FBOTextureSmplr);
    bool _2185 = in.normal0.x == 0.0;
    bool _2191;
    if (_2185)
    {
        _2191 = in.normal0.y == 0.0;
    }
    else
    {
        _2191 = _2185;
    }
    bool _2197;
    if (_2191)
    {
        _2197 = in.normal0.z == 0.0;
    }
    else
    {
        _2197 = _2191;
    }
    if (_2197)
    {
        out.gl_FragColor = srcColor;
        return out;
    }
    float3 baseColor = srcColor.xyz;
    if (buffer.u_enableMask > 0.5)
    {
        float4 maskTex = uMaskTexture.sample(uMaskTextureSmplr, in.uv0) * buffer.uMaskOpacity;
#ifdef AE_MASK_USE_CUSTOM_COLOR
        maskTex.x = buffer.uMaskColor.x;
        maskTex.y = buffer.uMaskColor.y;
        maskTex.z = buffer.uMaskColor.z;
#else
        float4 _1096 = maskTex;
        float _1100 = maskTex.w;
        float3 _1106 = fast::clamp(_1096.xyz / float3(fast::max(0.0001, _1100)), float3(0.0), float3(1.0));
        maskTex.x = _1106.x;
        maskTex.y = _1106.y;
        maskTex.z = _1106.z;
#endif
        float3 param_1 = srcColor.xyz;
        float3 param_2 = maskTex.xyz;
        float param_3 = maskTex.w;
        float3 _2237 = MaskBlend(param_1, param_2, param_3);
        baseColor = _2237;
    }
    float3 viewDir = fast::normalize(buffer.u_WorldSpaceCameraPos - in.pos0);
    float3 normalBase = fast::normalize(float3x3(buffer.uModel[0].xyz, buffer.uModel[1].xyz, buffer.uModel[2].xyz) * in.normal0);
    float3 normalTex = float3(0.0, 0.0, 1.0);
#ifdef AE_NORMALTEX_ENABLE
    normalTex = fast::normalize(((uNormalTexture.sample(uNormalTextureSmplr, in.uv0) * 2.0) - float4(1.0)).xyz);
#endif

    float3 finalColor = baseColor;
    float3 lightColor = float3(0.0);
    float lightOpacity = 0.0;
    if (buffer.u_enableSequin > 0.5)
    {
        float3 specular = baseColor * mix(float3(1.0), buffer.uSequinColor.xyz, float3(buffer.uSequinMetallic));
        float3 param_4 = normalBase;
        float3 param_5 = normalTex;
        float3 param_6 = fast::normalize(buffer.uSequinPos - in.pos0);
        float3 param_7 = specular;
        lightColor = GetSequinBRDF(param_4, param_5, param_6, param_7, buffer.uSequinNormalInt, buffer.uSequinRoughness) * buffer.uSequinColor.w;
        lightOpacity = uSequinMask.sample(uSequinMaskSmplr, in.uv0).x * buffer.uSequinOpacity;
        float3 param_8 = finalColor;
        float3 param_9 = lightColor;
        float param_10 = lightOpacity;
        float3 _2319 = SequinBlend(param_8, param_9, param_10);
        lightColor = _2319;
        float3 param_11 = finalColor;
        float3 param_12 = lightColor;
        float param_13 = 0.64999997615814208984375;
        float param_14 = 0.4000000059604644775390625;
        finalColor = darkOpt(param_11, param_12, param_13, param_14);
    }
    if (buffer.u_enableHighlight > 0.5)
    {
        float3 param_15 = normalBase;
        float3 param_16 = normalTex;
        float3 param_17 = viewDir;
        float3 param_18 = baseColor * buffer.uHighlightColor.xyz;
        lightColor = GetHighlightBRDF(param_15, param_16, param_17, param_18, buffer.uHighlightNormalInt, buffer.uHighlightDir, buffer.uHighlightRoughness, buffer.uHighlightMetallic, buffer.uHighlightColor) * buffer.uHighlightColor.w;
        lightOpacity = uHighlightMask.sample(uHighlightMaskSmplr, in.uv0).x * buffer.uHighlightOpacity;
        float3 param_19 = finalColor;
        float3 param_20 = lightColor;
        float param_21 = lightOpacity;
        float3 _2363 = HighlightBlend(param_19, param_20, param_21);
        finalColor = _2363;
    }
    if (buffer.u_enableLip > 0.5)
    {
        float3 param_22 = normalBase;
        float3 param_23 = normalTex;
        float3 param_24 = viewDir;
        float3 envColor = GetLipEnvColor(param_22, param_23, param_24, uUpperEnvMask, uUpperEnvMaskSmplr, in.uv0, buffer.uUpperEnvNormalInt, uUpperEnvTexture, uUpperEnvTextureSmplr, buffer.uUpperEnvRotate, buffer.uUpperEnvExposure, uLowerEnvMask, uLowerEnvMaskSmplr, buffer.uLowerEnvNormalInt, uLowerEnvTexture, uLowerEnvTextureSmplr, buffer.uLowerEnvRotate, buffer.uLowerEnvExposure);
        float3 param_25 = finalColor;
        float3 param_26 = envColor;
        float param_27 = 1.0 * buffer.uLipOpacity;
        float3 _2385 = LipBlend(param_25, param_26, param_27);
        finalColor = _2385;
    }
    float segWeight = GetFaceSeg(uFaceSeg, uFaceSegSmplr, in.faceUV, buffer.uFaceSegDetected, uTeethSeg, uTeethSegSmplr, in.teethUV, buffer.uTeethSegDetected);
    finalColor = mix(srcColor.xyz, finalColor, float3(buffer.uOpacity * segWeight));
    out.gl_FragColor = float4(fast::clamp(finalColor, float3(0.0), float3(1.0)), 1.0) * srcColor.w;
    return out;
}

