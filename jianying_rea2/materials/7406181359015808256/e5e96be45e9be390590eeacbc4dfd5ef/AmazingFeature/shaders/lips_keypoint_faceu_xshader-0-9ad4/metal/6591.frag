#pragma clang diagnostic ignored "-Wmissing-prototypes"
#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

// Uniform buffer structure
struct buffer_t
{
    float opacity;
    float intensity;
#ifdef AMAZING_USE_CUSTOM_COLOR
    float3 customColor;
#endif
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

#if defined(AMAZING_USE_BLENDMODE_COLOR)

static inline __attribute__((always_inline))
float3 rgb2hsl(float3 c)
{
    float h = 0.0;
    float s = 0.0;
    float l = 0.0;
    float r = c.r;
    float g = c.g;
    float b = c.b;
    float cMin = min(r, min(g, b));
    float cMax = max(r, max(g, b));
    l = (cMax + cMin) / 2.0;
    if (cMax > cMin) {
        float cDelta = cMax - cMin;
        s = l < 0.0 ? cDelta / (cMax + cMin) : cDelta / (2.0 - (cMax + cMin));
        if (r == cMax) {
            h = (g - b) / cDelta;
        } else if (g == cMax) {
            h = 2.0 + (b - r) / cDelta;
        } else {
            h = 4.0 + (r - g) / cDelta;
        }
        if (h < 0.0) {
            h += 6.0;
        }
        h = h / 6.0;
    }
    return float3(h, s, l);
}

static inline __attribute__((always_inline))
float3 hsl2rgb(float3 c)
{
    float3 rgb = clamp(abs(fmod(float3(c.x * 6.0) + float3(0.0, 4.0, 2.0), 6.0) - float3(3.0)) - float3(1.0), 0.0, 1.0);
    return float3(c.z) + c.y * (rgb - float3(0.5)) * (1.0 - abs(2.0 * c.z - 1.0));
}

static inline __attribute__((always_inline))
float getgray(float3 col) {
    return dot(col, float3(0.299, 0.587, 0.114));
}

static inline __attribute__((always_inline))
float3 BlendColor(float3 base, float3 blend) {
    float3 resultCol = float3(0.0);
    float blendGray = getgray(blend);
    float baseGray = getgray(base);
    if (blendGray > baseGray) {
        // 避免除以零，虽然源 GLSL 未处理，但建议加上保护，或保持原样
        float scale = (blendGray > 0.00001) ? (baseGray / blendGray) : 0.0;
        resultCol = scale * blend;
    } else {
        float3 overcol = float3(1.0) * (baseGray - blendGray) + blend;
        // 源 GLSL 中此处有被注释掉的代码，逻辑为空
        if (overcol.r > 1.0 || overcol.g > 1.0 || overcol.b > 1.0) {
             // overcol = ...
        }
        resultCol = overcol;
    }
    return resultCol;
}

static inline __attribute__((always_inline))
float3 BlendColor2(float3 base, float3 blend)
{
    float3 baseHsl = rgb2hsl(blend);
    return hsl2rgb(float3(baseHsl.r, baseHsl.g, rgb2hsl(base).b));
}

// 带 opacity 的重载版本
static inline __attribute__((always_inline))
float3 BlendColor(thread const float3& base, thread const float3& blend, float opacity)
{
    return (BlendColor(base, blend) * opacity + base * (1.0 - opacity));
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

#ifdef AMAZING_USE_BLENDMODE_COLOR
    ret = BlendColor(base, blend, opacity);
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
                         texture2d<float> u_FBOTexture [[texture(0)]],
                         texture2d<float> sucaiImageTexture [[texture(1)]],
                         texture2d<float> reflectImageTexture [[texture(2)]],
#ifdef USE_SEG
                         texture2d<float> segMaskTexture [[texture(3)]],
#endif
                         sampler u_FBOTextureSmplr [[sampler(0)]],
                         sampler sucaiImageTextureSmplr [[sampler(1)]],
                         sampler reflectImageTextureSmplr [[sampler(2)]],
#ifdef USE_SEG
                         sampler segMaskTextureSmplr [[sampler(3)]],
#endif
                         constant buffer_t& buffer [[buffer(0)]]
)
{
    main0_out out = {};

    // Get input content (replaces textureFromInput)
    float4 src = u_FBOTexture.sample(u_FBOTextureSmplr, in.texCoord);
    
    float nonZeroSrcAlpha = step(0.0, -src.w) * 0.000001 + src.w;
    float3 srcColor = fast::clamp(src.xyz / nonZeroSrcAlpha, float3(0.0), float3(1.0));
    float3 blendColor = srcColor;
    float blendAlpha = src.w;

#ifdef AMAZING_USE_SUCAI
    float4 sucai = sucaiImageTexture.sample(sucaiImageTextureSmplr, in.sucaiTexCoord) * fast::clamp(buffer.intensity * buffer.opacity, 0.0, 1.0);
#ifdef AMAZING_USE_CUSTOM_COLOR
    sucai.xyz = buffer.customColor * sucai.w;
#endif
    float nonZeroSucaiAlpha = step(0.0, -sucai.w) * 0.000001 + sucai.w;
    sucai.xyz = ApplyBlendMode(blendColor, fast::clamp(sucai.xyz / nonZeroSucaiAlpha, float3(0.0), float3(1.0)), 1.0);
    blendColor = mix(blendColor, sucai.xyz, sucai.w);
    blendAlpha = mix(sucai.w, 1.0, blendAlpha);
#endif

#ifdef AMAZING_USE_REFLECT
    float4 reflect = reflectImageTexture.sample(reflectImageTextureSmplr, in.sucaiTexCoord) * fast::clamp(buffer.intensity * buffer.opacity, 0.0, 1.0);
    float nonZeroReflectAlpha = step(0.0, -reflect.w) * 0.000001 + reflect.w;
    reflect.xyz = ApplyReflectBlendMode(blendColor, fast::clamp(reflect.xyz / nonZeroReflectAlpha, float3(0.0), float3(1.0)), 1.0);
    blendColor = mix(blendColor, reflect.xyz, reflect.w);
    blendAlpha = mix(reflect.w, 1.0, blendAlpha);
#endif

#ifdef USE_SEG
    float seg_opacity = segMaskTexture.sample(segMaskTextureSmplr, in.segCoord).x;
    if (any(fast::clamp(in.segCoord, float2(0.0), float2(1.0)) != in.segCoord)) 
    {
        seg_opacity = 1.0;
    }
    blendColor = mix(srcColor, blendColor, seg_opacity);
#endif

    out.gl_FragColor = float4(blendColor, 1.0) * blendAlpha;
    return out;
}