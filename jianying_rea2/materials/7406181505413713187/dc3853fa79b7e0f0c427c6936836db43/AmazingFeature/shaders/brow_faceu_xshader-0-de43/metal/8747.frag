#pragma clang diagnostic ignored "-Wmissing-prototypes"

#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

struct buffer_t
{
#ifdef BROWTHIN
    float thinIntensity;
    float thinOpacity;
#endif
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
#ifdef BROWTHIN
    float2 texCoord1 [[user(texCoord1)]];
#endif
#ifdef USE_SEG
    float2 segCoord [[user(segCoord)]];
#endif
};

#ifdef AMAZING_USE_BLENDMODE_MUTIPLAY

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

#ifdef AMAZING_USE_BLENDMODE_OVERLAY

static inline __attribute__((always_inline))
float BlendOverlay(thread const float& base, thread const float& blend)
{
    float _183;
    if (base < 0.5)
    {
        _183 = (2.0 * base) * blend;
    }
    else
    {
        _183 = 1.0 - ((2.0 * (1.0 - base)) * (1.0 - blend));
    }
    return _183;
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

#ifdef AMAZING_USE_BLENDMODE_ADD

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

#ifdef AMAZING_USE_BLENDMODE_SCREEN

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

#ifdef AMAZING_USE_BLENDMODE_SOFTLIGHT

static inline __attribute__((always_inline))
float BlendSoftLight(thread const float& base, thread const float& blend)
{
    float _289;
    if (blend < 0.5)
    {
        _289 = ((2.0 * base) * blend) + ((base * base) * (1.0 - (2.0 * blend)));
    }
    else
    {
        _289 = (sqrt(base) * ((2.0 * blend) - 1.0)) + ((2.0 * base) * (1.0 - blend));
    }
    return _289;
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

#ifdef AMAZING_USE_BLENDMODE_AVERAGE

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

#ifdef AMAZING_USE_BLENDMODE_COLORBURN

static inline __attribute__((always_inline))
float BlendColorBurn(thread const float& base, thread const float& blend)
{
    float _382;
    if (blend == 0.0)
    {
        _382 = blend;
    }
    else
    {
        _382 = fast::max(1.0 - ((1.0 - base) / blend), 0.0);
    }
    return _382;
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

#ifdef AMAZING_USE_BLENDMODE_COLORDODGE

static inline __attribute__((always_inline))
float BlendColorDodge(thread const float& base, thread const float& blend)
{
    float _436;
    if (blend == 1.0)
    {
        _436 = blend;
    }
    else
    {
        _436 = fast::min(base / (1.0 - blend), 1.0);
    }
    return _436;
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

#ifdef AMAZING_USE_BLENDMODE_DARKEN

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

#ifdef AMAZING_USE_BLENDMODE_DIFFERENCE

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

#ifdef AMAZING_USE_BLENDMODE_EXCLUSION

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

#ifdef AMAZING_USE_BLENDMODE_LIGHTEN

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

#ifdef AMAZING_USE_BLENDMODE_LINEARDODGE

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
    ret = BlendMultiply(base, blend, opacity);
#endif

#ifdef AMAZING_USE_BLENDMODE_OVERLAY
    ret = BlendOverlay(base, blend, opacity);
#endif

#ifdef AMAZING_USE_BLENDMODE_ADD
    ret = BlendAdd(base, blend, opacity);
#endif

#ifdef AMAZING_USE_BLENDMODE_SCREEN
    ret = BlendScreen(base, blend, opacity);
#endif

#ifdef AMAZING_USE_BLENDMODE_SOFTLIGHT
    ret = BlendSoftLight(base, blend, opacity);
#endif

#ifdef AMAZING_USE_BLENDMODE_AVERAGE
    ret = BlendAverage(base, blend, opacity);
#endif

#ifdef AMAZING_USE_BLENDMODE_COLORBURN
    ret = BlendColorBurn(base, blend, opacity);
#endif

#ifdef AMAZING_USE_BLENDMODE_COLORDODGE
    ret = BlendColorDodge(base, blend, opacity);
#endif

#ifdef AMAZING_USE_BLENDMODE_DARKEN
    ret = BlendDarken(base, blend, opacity);
#endif

#ifdef AMAZING_USE_BLENDMODE_DIFFERENCE
    ret = BlendDifference(base, blend, opacity);
#endif

#ifdef AMAZING_USE_BLENDMODE_EXCLUSION
    ret = BlendExclusion(base, blend, opacity);
#endif

#ifdef AMAZING_USE_BLENDMODE_LIGHTEN
    ret = BlendLighten(base, blend, opacity);
#endif

#ifdef AMAZING_USE_BLENDMODE_LINEARDODGE
    ret = BlendLinearDodge(base, blend, opacity);
#endif
    return ret;
}

fragment main0_out main0(main0_in in [[stage_in]], constant buffer_t& buffer,
#ifdef BROWTHIN
texture2d<float> maskImageTexture [[texture(0)]],
#endif
texture2d<float> u_FBOTexture [[texture(1)]], texture2d<float> sucaiImageTexture [[texture(2)]],
#ifdef USE_SEG
texture2d<float> segMaskTexture [[texture(3)]],
#endif
#ifdef BROWTHIN
sampler maskImageTextureSmplr [[sampler(0)]],
#endif
sampler u_FBOTextureSmplr [[sampler(1)]], sampler sucaiImageTextureSmplr [[sampler(2)]]
#ifdef USE_SEG
, sampler segMaskTextureSmplr [[sampler(3)]]
#endif
)
{
    main0_out out = {};
#ifdef BROWTHIN
    float2 offset = in.texCoord1 - in.texCoord;
    float weight = maskImageTexture.sample(maskImageTextureSmplr, in.sucaiTexCoord).x;
    offset = ((offset * weight) * buffer.thinIntensity) * buffer.thinOpacity;
    float2 coord = in.texCoord + offset;
#else
    float2 coord = in.texCoord;
#endif
    float4 src = u_FBOTexture.sample(u_FBOTextureSmplr, coord);
    float4 sucai = sucaiImageTexture.sample(sucaiImageTextureSmplr, in.sucaiTexCoord) * fast::clamp(buffer.intensity * buffer.opacity, 0.0, 1.0);
    float nonZeroSrcAlpha = (step(0.0, -src.w) * 9.9999999747524270787835121154785e-07) + src.w;
    float nonZeroSucaiAlpha = (step(0.0, -sucai.w) * 9.9999999747524270787835121154785e-07) + sucai.w;
    float3 srcColor = fast::clamp(src.xyz / float3(nonZeroSrcAlpha), float3(0.0), float3(1.0));
    float3 param = srcColor;
    float3 param_1 = fast::clamp(sucai.xyz / float3(nonZeroSucaiAlpha), float3(0.0), float3(1.0));
    float param_2 = 1.0;
    float3 blendColor = ApplyBlendMode(param, param_1, param_2);
    blendColor = mix(srcColor, blendColor, float3(sucai.w));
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
