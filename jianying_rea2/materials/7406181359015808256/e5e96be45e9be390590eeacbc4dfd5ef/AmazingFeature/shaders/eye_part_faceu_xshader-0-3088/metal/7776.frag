#pragma clang diagnostic ignored "-Wmissing-prototypes"
#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

// Uniform buffer structure
struct buffer_t
{
    float opacity;
    float intensity;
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

// --- Helper Functions ---

static inline __attribute__((always_inline))
float getgray(thread const float3& col)
{
    return dot(col, float3(0.299, 0.587, 0.114));
}

// --- Blend Mode Implementations ---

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
    return float3(BlendOverlay(base.r, blend.r), BlendOverlay(base.g, blend.g), BlendOverlay(base.b, blend.b));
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
    return float3(BlendSoftLight(base.r, blend.r), BlendSoftLight(base.g, blend.g), BlendSoftLight(base.b, blend.b));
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
    return float3(BlendColorBurn(base.r, blend.r), BlendColorBurn(base.g, blend.g), BlendColorBurn(base.b, blend.b));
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
    return float3(BlendColorDodge(base.r, blend.r), BlendColorDodge(base.g, blend.g), BlendColorDodge(base.b, blend.b));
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
    return float3(BlendDarken(base.r, blend.r), BlendDarken(base.g, blend.g), BlendDarken(base.b, blend.b));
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
    return float3(BlendLighten(base.r, blend.r), BlendLighten(base.g, blend.g), BlendLighten(base.b, blend.b));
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
float3 BlendColor(thread const float3& base, thread const float3& blend)
{
    float3 resultCol = float3(0.0);
    float blendGray = getgray(blend);
    float baseGray = getgray(base);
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
float3 BlendColor(thread const float3& base, thread const float3& blend, float opacity)
{
    return (BlendColor(base, blend) * opacity + base * (1.0 - opacity));
}
#endif

// --- Apply Functions ---

static inline __attribute__((always_inline))
float3 ApplyBlendModeColor(thread const float3& base, thread const float3& blend, float opacity)
{
    float3 ret = blend;
#ifdef AMAZING_USE_BLENDMODE_COLOR
    ret = BlendColor(base, blend, opacity);
#endif
    return ret;
}

static inline __attribute__((always_inline))
float3 ApplyBlendModeMultiply(thread const float3& base, thread const float3& blend, float opacity)
{
    float3 ret = blend;
#ifdef AMAZING_USE_BLENDMODE_MUTIPLAY
    ret = BlendMultiply(base, blend, opacity);
#endif
    return ret;
}

static inline __attribute__((always_inline))
float3 ApplyBlendModeScreen(thread const float3& base, thread const float3& blend, float opacity)
{
    float3 ret = blend;
#ifdef AMAZING_USE_BLENDMODE_SCREEN
    ret = BlendScreen(base, blend, opacity);
#endif
    return ret;
}

// --- Main Function ---

fragment main0_out main0(main0_in in [[stage_in]],
                         texture2d<float> u_FBOTexture [[texture(0)]],
                         texture2d<float> blendmodeColorTexture [[texture(1)]],
                         texture2d<float> blendmodeMultiplyTexture [[texture(2)]],
                         texture2d<float> blendmodeScreenTexture [[texture(3)]],
#ifdef USE_SEG
                         texture2d<float> segMaskTexture [[texture(4)]],
#endif
                         sampler u_FBOTextureSmplr [[sampler(0)]],
                         sampler blendmodeColorTextureSmplr [[sampler(1)]],
                         sampler blendmodeMultiplyTextureSmplr [[sampler(2)]],
                         sampler blendmodeScreenTextureSmplr [[sampler(3)]],
#ifdef USE_SEG
                         sampler segMaskTextureSmplr [[sampler(4)]],
#endif
                         constant buffer_t& buffer [[buffer(0)]]
)
{
    main0_out out = {};
    
    // Fetch and process Source Input
    float4 src = u_FBOTexture.sample(u_FBOTextureSmplr, in.texCoord);
    
    float nonZeroSrcAlpha = step(0.0, -src.w) * 0.000001 + src.w;
    float3 srcColor = fast::clamp(src.xyz / nonZeroSrcAlpha, float3(0.0), float3(1.0));
    float3 blendColor = srcColor;

#ifdef AMAZING_USE_BLENDMODE_COLOR_TEXTURE
    float4 color_sucai = blendmodeColorTexture.sample(blendmodeColorTextureSmplr, in.sucaiTexCoord) * fast::clamp(buffer.intensity * buffer.opacity, 0.0, 1.0);
    float nonZeroColorSucaiAlpha = step(0.0, -color_sucai.w) * 0.000001 + color_sucai.w;
    color_sucai.xyz = ApplyBlendModeColor(blendColor, fast::clamp(color_sucai.xyz / nonZeroColorSucaiAlpha, float3(0.0), float3(1.0)), 1.0);
    blendColor = mix(blendColor, color_sucai.xyz, color_sucai.w);
#endif

#ifdef AMAZING_USE_BLENDMODE_MUTIPLAY_TEXTURE
    float4 multiply_sucai = blendmodeMultiplyTexture.sample(blendmodeMultiplyTextureSmplr, in.sucaiTexCoord) * fast::clamp(buffer.intensity * buffer.opacity, 0.0, 1.0);
    float nonZeroMultiplySucaiAlpha = step(0.0, -multiply_sucai.w) * 0.000001 + multiply_sucai.w;
    multiply_sucai.xyz = ApplyBlendModeMultiply(blendColor, fast::clamp(multiply_sucai.xyz / nonZeroMultiplySucaiAlpha, float3(0.0), float3(1.0)), 1.0);
    blendColor = mix(blendColor, multiply_sucai.xyz, multiply_sucai.w);
#endif

#ifdef AMAZING_USE_BLENDMODE_SCREEN_TEXTURE
    float4 screen_sucai = blendmodeScreenTexture.sample(blendmodeScreenTextureSmplr, in.sucaiTexCoord) * fast::clamp(buffer.intensity * buffer.opacity, 0.0, 1.0);
    float nonZeroScreenSucaiAlpha = step(0.0, -screen_sucai.w) * 0.000001 + screen_sucai.w;
    screen_sucai.xyz = ApplyBlendModeScreen(blendColor, fast::clamp(screen_sucai.xyz / nonZeroScreenSucaiAlpha, float3(0.0), float3(1.0)), 1.0);
    blendColor = mix(blendColor, screen_sucai.xyz, screen_sucai.w);
#endif

#ifdef USE_SEG
    float seg_opacity = segMaskTexture.sample(segMaskTextureSmplr, in.segCoord).x;
    if (any(fast::clamp(in.segCoord, float2(0.0), float2(1.0)) != in.segCoord)) 
    {
        seg_opacity = 1.0;
    }
    blendColor = mix(srcColor, blendColor, seg_opacity);
#endif

    out.gl_FragColor = float4(blendColor, 1.0) * src.w;
    return out;
}