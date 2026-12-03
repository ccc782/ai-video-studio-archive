#pragma clang diagnostic ignored "-Wmissing-prototypes"
#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

// Uniform buffer structure
struct buffer_t
{
    float opacity;
    float intensity;
    float sucaiIntensity;
    float sucaiOpacity;
    float reflectIntensity;
    float reflectOpacity;
};

// Output structure
struct main0_out
{
    float4 gl_FragColor [[color(0)]];
};

// Input structure
struct main0_in
{
    float2 texCoord [[user(texCoord)]];
    float2 sucaiTexCoord [[user(sucaiTexCoord)]];
    float weight [[user(weight)]];
#ifdef USE_SEG
    float2 segCoord [[user(segCoord)]];
#endif
};

// --- Blend Mode Helper Functions ---

#if defined(AMAZING_USE_BLENDMODE_MUTIPLAY) || defined(AMAZING_USE_BLENDMODE_MUTIPLAY_FORREFLECT)
static inline __attribute__((always_inline))
float3 BlendMultiply(thread const float3& base, thread const float3& blend)
{
    return base * blend;
}
static inline __attribute__((always_inline))
float3 BlendMultiply(thread const float3& base, thread const float3& blend, float opacity)
{
    return (BlendMultiply(base, blend) * opacity + base * (1.0 - opacity));
}
#endif

#if defined(AMAZING_USE_BLENDMODE_OVERLAY) || defined(AMAZING_USE_BLENDMODE_OVERLAY_FORREFLECT)
static inline __attribute__((always_inline))
float BlendOverlay(float base, float blend)
{
    return base < 0.5 ? (2.0 * base * blend) : (1.0 - 2.0 * (1.0 - base) * (1.0 - blend));
}
static inline __attribute__((always_inline))
float3 BlendOverlay(thread const float3& base, thread const float3& blend)
{
    return float3(BlendOverlay(base.x, blend.x), BlendOverlay(base.y, blend.y), BlendOverlay(base.z, blend.z));
}
static inline __attribute__((always_inline))
float3 BlendOverlay(thread const float3& base, thread const float3& blend, float opacity)
{
    return (BlendOverlay(base, blend) * opacity + base * (1.0 - opacity));
}
#endif

#if defined(AMAZING_USE_BLENDMODE_ADD) || defined(AMAZING_USE_BLENDMODE_ADD_FORREFLECT)
static inline __attribute__((always_inline))
float3 BlendAdd(thread const float3& base, thread const float3& blend)
{
    return min(base + blend, float3(1.0));
}
static inline __attribute__((always_inline))
float3 BlendAdd(thread const float3& base, thread const float3& blend, float opacity)
{
    return (BlendAdd(base, blend) * opacity + base * (1.0 - opacity));
}
#endif

#if defined(AMAZING_USE_BLENDMODE_SCREEN) || defined(AMAZING_USE_BLENDMODE_SCREEN_FORREFLECT)
static inline __attribute__((always_inline))
float3 BlendScreen(thread const float3& base, thread const float3& blend)
{
    return float3(1.0) - ((float3(1.0) - base) * (float3(1.0) - blend));
}
static inline __attribute__((always_inline))
float3 BlendScreen(thread const float3& base, thread const float3& blend, float opacity)
{
    return (BlendScreen(base, blend) * opacity + base * (1.0 - opacity));
}
#endif

#if defined(AMAZING_USE_BLENDMODE_SOFTLIGHT) || defined(AMAZING_USE_BLENDMODE_SOFTLIGHT_FORREFLECT)
static inline __attribute__((always_inline))
float BlendSoftLight(float base, float blend)
{
    return (blend < 0.5) ? (2.0 * base * blend + base * base * (1.0 - 2.0 * blend)) : (sqrt(base) * (2.0 * blend - 1.0) + 2.0 * base * (1.0 - blend));
}
static inline __attribute__((always_inline))
float3 BlendSoftLight(thread const float3& base, thread const float3& blend)
{
    return float3(BlendSoftLight(base.x, blend.x), BlendSoftLight(base.y, blend.y), BlendSoftLight(base.z, blend.z));
}
static inline __attribute__((always_inline))
float3 BlendSoftLight(thread const float3& base, thread const float3& blend, float opacity)
{
    return (BlendSoftLight(base, blend) * opacity + base * (1.0 - opacity));
}
#endif

#if defined(AMAZING_USE_BLENDMODE_AVERAGE) || defined(AMAZING_USE_BLENDMODE_AVERAGE_FORREFLECT)
static inline __attribute__((always_inline))
float3 BlendAverage(thread const float3& base, thread const float3& blend)
{
    return (base + blend) / 2.0;
}
static inline __attribute__((always_inline))
float3 BlendAverage(thread const float3& base, thread const float3& blend, float opacity)
{
    return (BlendAverage(base, blend) * opacity + base * (1.0 - opacity));
}
#endif

#if defined(AMAZING_USE_BLENDMODE_COLORBURN) || defined(AMAZING_USE_BLENDMODE_COLORBURN_FORREFLECT)
static inline __attribute__((always_inline))
float BlendColorBurn(float base, float blend)
{
    return (blend == 0.0) ? blend : max((1.0 - ((1.0 - base) / blend)), 0.0);
}
static inline __attribute__((always_inline))
float3 BlendColorBurn(thread const float3& base, thread const float3& blend)
{
    return float3(BlendColorBurn(base.x, blend.x), BlendColorBurn(base.y, blend.y), BlendColorBurn(base.z, blend.z));
}
static inline __attribute__((always_inline))
float3 BlendColorBurn(thread const float3& base, thread const float3& blend, float opacity)
{
    return (BlendColorBurn(base, blend) * opacity + base * (1.0 - opacity));
}
#endif

#if defined(AMAZING_USE_BLENDMODE_COLORDODGE) || defined(AMAZING_USE_BLENDMODE_COLORDODGE_FORREFLECT)
static inline __attribute__((always_inline))
float BlendColorDodge(float base, float blend)
{
    return (blend == 1.0) ? blend : min(base / (1.0 - blend), 1.0);
}
static inline __attribute__((always_inline))
float3 BlendColorDodge(thread const float3& base, thread const float3& blend)
{
    return float3(BlendColorDodge(base.x, blend.x), BlendColorDodge(base.y, blend.y), BlendColorDodge(base.z, blend.z));
}
static inline __attribute__((always_inline))
float3 BlendColorDodge(thread const float3& base, thread const float3& blend, float opacity)
{
    return (BlendColorDodge(base, blend) * opacity + base * (1.0 - opacity));
}
#endif

#if defined(AMAZING_USE_BLENDMODE_DARKEN) || defined(AMAZING_USE_BLENDMODE_DARKEN_FORREFLECT)
static inline __attribute__((always_inline))
float BlendDarken(float base, float blend)
{
    return min(blend, base);
}
static inline __attribute__((always_inline))
float3 BlendDarken(thread const float3& base, thread const float3& blend)
{
    return float3(BlendDarken(base.x, blend.x), BlendDarken(base.y, blend.y), BlendDarken(base.z, blend.z));
}
static inline __attribute__((always_inline))
float3 BlendDarken(thread const float3& base, thread const float3& blend, float opacity)
{
    return (BlendDarken(base, blend) * opacity + base * (1.0 - opacity));
}
#endif

#if defined(AMAZING_USE_BLENDMODE_DIFFERENCE) || defined(AMAZING_USE_BLENDMODE_DIFFERENCE_FORREFLECT)
static inline __attribute__((always_inline))
float3 BlendDifference(thread const float3& base, thread const float3& blend)
{
    return abs(base - blend);
}
static inline __attribute__((always_inline))
float3 BlendDifference(thread const float3& base, thread const float3& blend, float opacity)
{
    return (BlendDifference(base, blend) * opacity + base * (1.0 - opacity));
}
#endif

#if defined(AMAZING_USE_BLENDMODE_EXCLUSION) || defined(AMAZING_USE_BLENDMODE_EXCLUSION_FORREFLECT)
static inline __attribute__((always_inline))
float3 BlendExclusion(thread const float3& base, thread const float3& blend)
{
    return base + blend - 2.0 * base * blend;
}
static inline __attribute__((always_inline))
float3 BlendExclusion(thread const float3& base, thread const float3& blend, float opacity)
{
    return (BlendExclusion(base, blend) * opacity + base * (1.0 - opacity));
}
#endif

#if defined(AMAZING_USE_BLENDMODE_LIGHTEN) || defined(AMAZING_USE_BLENDMODE_LIGHTEN_FORREFLECT)
static inline __attribute__((always_inline))
float BlendLighten(float base, float blend)
{
    return max(blend, base);
}
static inline __attribute__((always_inline))
float3 BlendLighten(thread const float3& base, thread const float3& blend)
{
    return float3(BlendLighten(base.x, blend.x), BlendLighten(base.y, blend.y), BlendLighten(base.z, blend.z));
}
static inline __attribute__((always_inline))
float3 BlendLighten(thread const float3& base, thread const float3& blend, float opacity)
{
    return (BlendLighten(base, blend) * opacity + base * (1.0 - opacity));
}
#endif

#if defined(AMAZING_USE_BLENDMODE_LINEARDODGE) || defined(AMAZING_USE_BLENDMODE_LINEARDODGE_FORREFLECT)
static inline __attribute__((always_inline))
float BlendLinearDodge(float base, float blend)
{
    return min(base + blend, 1.0);
}
static inline __attribute__((always_inline))
float3 BlendLinearDodge(thread const float3& base, thread const float3& blend)
{
    return min(base + blend, float3(1.0));
}
static inline __attribute__((always_inline))
float3 BlendLinearDodge(thread const float3& base, thread const float3& blend, float opacity)
{
    return (BlendLinearDodge(base, blend) * opacity + base * (1.0 - opacity));
}
#endif

// --- Apply Blend Mode Functions ---

static inline __attribute__((always_inline))
float3 ApplyBlendMode(thread const float3& base, thread const float3& blend, float opacity)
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

static inline __attribute__((always_inline))
float3 ApplyReflectBlendMode(thread const float3& base, thread const float3& blend, float opacity)
{
    float3 ret = blend;
#ifdef AMAZING_USE_BLENDMODE_MUTIPLAY_FORREFLECT
    ret = BlendMultiply(base, blend, opacity);
#endif

#ifdef AMAZING_USE_BLENDMODE_OVERLAY_FORREFLECT
    ret = BlendOverlay(base, blend, opacity);
#endif

#ifdef AMAZING_USE_BLENDMODE_ADD_FORREFLECT
    ret = BlendAdd(base, blend, opacity);
#endif

#ifdef AMAZING_USE_BLENDMODE_SCREEN_FORREFLECT
    ret = BlendScreen(base, blend, opacity);
#endif

#ifdef AMAZING_USE_BLENDMODE_SOFTLIGHT_FORREFLECT
    ret = BlendSoftLight(base, blend, opacity);
#endif

#ifdef AMAZING_USE_BLENDMODE_AVERAGE_FORREFLECT
    ret = BlendAverage(base, blend, opacity);
#endif

#ifdef AMAZING_USE_BLENDMODE_COLORBURN_FORREFLECT
    ret = BlendColorBurn(base, blend, opacity);
#endif

#ifdef AMAZING_USE_BLENDMODE_COLORDODGE_FORREFLECT
    ret = BlendColorDodge(base, blend, opacity);
#endif

#ifdef AMAZING_USE_BLENDMODE_DARKEN_FORREFLECT
    ret = BlendDarken(base, blend, opacity);
#endif

#ifdef AMAZING_USE_BLENDMODE_DIFFERENCE_FORREFLECT
    ret = BlendDifference(base, blend, opacity);
#endif

#ifdef AMAZING_USE_BLENDMODE_EXCLUSION_FORREFLECT
    ret = BlendExclusion(base, blend, opacity);
#endif

#ifdef AMAZING_USE_BLENDMODE_LIGHTEN_FORREFLECT
    ret = BlendLighten(base, blend, opacity);
#endif

#ifdef AMAZING_USE_BLENDMODE_LINEARDODGE_FORREFLECT
    ret = BlendLinearDodge(base, blend, opacity);
#endif
    return ret;
}

// --- Main Function ---

fragment main0_out main0(main0_in in [[stage_in]],
                         texture2d<float> inputImageTexture [[texture(0)]],
                         texture2d<float> sucaiImageTexture [[texture(1)]],
                         texture2d<float> reflectImageTexture [[texture(2)]],
#ifdef USE_SEG
                         texture2d<float> segMaskTexture [[texture(3)]],
#endif
                         sampler inputImageTextureSmplr [[sampler(0)]],
                         sampler sucaiImageTextureSmplr [[sampler(1)]],
                         sampler reflectImageTextureSmplr [[sampler(2)]],
#ifdef USE_SEG
                         sampler segMaskTextureSmplr [[sampler(3)]],
#endif
                         constant buffer_t& buffer [[buffer(0)]]
)
{
    main0_out out = {};

    // inputImageTexture 对应原来的 textureFromInput 或直接 texture2D 采样
    float4 src = inputImageTexture.sample(inputImageTextureSmplr, in.texCoord);
    
    float nonZeroSrcAlpha = step(0.0, -src.w) * 0.000001 + src.w;
    float3 srcColor = fast::clamp(src.xyz / nonZeroSrcAlpha, float3(0.0), float3(1.0));
    float3 blendColor = srcColor;

#ifdef AMAZING_USE_SUCAI
    // 使用 buffer.sucaiIntensity 和 buffer.sucaiOpacity
    float4 sucai = sucaiImageTexture.sample(sucaiImageTextureSmplr, in.sucaiTexCoord) * fast::clamp(buffer.sucaiIntensity * buffer.sucaiOpacity, 0.0, 1.0);
    float nonZeroSucaiAlpha = step(0.0, -sucai.w) * 0.000001 + sucai.w;
    sucai.xyz = ApplyBlendMode(blendColor, fast::clamp(sucai.xyz / nonZeroSucaiAlpha, float3(0.0), float3(1.0)), 1.0);
    blendColor = mix(blendColor, sucai.xyz, sucai.w);
#endif

#ifdef AMAZING_USE_REFLECT
    // 使用 buffer.reflectIntensity 和 buffer.reflectOpacity
    float4 reflect = reflectImageTexture.sample(reflectImageTextureSmplr, in.sucaiTexCoord) * fast::clamp(buffer.reflectIntensity * buffer.reflectOpacity, 0.0, 1.0);
    float nonZeroReflectAlpha = step(0.0, -reflect.w) * 0.000001 + reflect.w;
    reflect.xyz = ApplyReflectBlendMode(blendColor, fast::clamp(reflect.xyz / nonZeroReflectAlpha, float3(0.0), float3(1.0)), 1.0);
    blendColor = mix(blendColor, reflect.xyz, reflect.w);
#endif

#ifdef USE_SEG
    float seg_opacity = segMaskTexture.sample(segMaskTextureSmplr, in.segCoord).x;
    if (any(fast::clamp(in.segCoord, float2(0.0), float2(1.0)) != in.segCoord)) 
    {
        seg_opacity = 1.0;
    }
    blendColor = mix(srcColor, blendColor, seg_opacity);
#endif

    // 最后的混合逻辑，注意使用了 in.weight
    out.gl_FragColor = float4(mix(srcColor, blendColor, in.weight * buffer.intensity * buffer.opacity), 1.0) * src.w;
    
    return out;
}