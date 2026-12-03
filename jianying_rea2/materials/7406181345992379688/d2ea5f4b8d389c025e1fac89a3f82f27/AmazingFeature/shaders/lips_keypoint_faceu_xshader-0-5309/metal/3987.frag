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
    float3 param = base;
    float3 param_1 = blend;
    float param_2 = opacity;
    ret = BlendColor(param, param_1, param_2);
    return ret;
}

static inline __attribute__((always_inline))
float3 ApplyReflectBlendMode(thread const float3& base, thread const float3& blend, thread const float& opacity)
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

fragment main0_out main0(main0_in in [[stage_in]], constant buffer_t& buffer, texture2d<float> u_FBOTexture [[texture(0)]], sampler u_FBOTextureSmplr [[sampler(0)]]
#ifdef AMAZING_USE_SUCAI
, texture2d<float> sucaiImageTexture [[texture(1)]], sampler sucaiImageTextureSmplr [[sampler(1)]]
#endif
#ifdef AMAZING_USE_REFLECT
, texture2d<float> reflectImageTexture [[texture(2)]], sampler reflectImageTextureSmplr [[sampler(2)]]
#endif
#ifdef USE_SEG
, texture2d<float> segMaskTexture [[texture(3)]], sampler segMaskTextureSmplr [[sampler(3)]]
#endif
)
{
    main0_out out = {};
    float4 src = textureFromInput(u_FBOTexture, u_FBOTextureSmplr, in.texCoord);
    float nonZeroSrcAlpha = (step(0.0, -src.w) * 9.9999999747524270787835121154785e-07) + src.w;
    float3 srcColor = fast::clamp(src.xyz / float3(nonZeroSrcAlpha), float3(0.0), float3(1.0));
    float3 blendColor = srcColor;
    float blendAlpha = src.w;
#ifdef AMAZING_USE_SUCAI
    float4 sucai = sucaiImageTexture.sample(sucaiImageTextureSmplr, in.sucaiTexCoord) * fast::clamp(buffer.intensity * buffer.opacity, 0.0, 1.0);
#ifdef AMAZING_USE_CUSTOM_COLOR
    sucai.xyz = buffer.customColor * sucai.w;
#endif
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
#ifdef AMAZING_USE_REFLECT
    float4 _reflect = reflectImageTexture.sample(reflectImageTextureSmplr, in.sucaiTexCoord) * fast::clamp(buffer.intensity * buffer.opacity, 0.0, 1.0);
    float nonZeroReflectAlpha = (step(0.0, -_reflect.w) * 9.9999999747524270787835121154785e-07) + _reflect.w;
    _reflect.xyz = ApplyReflectBlendMode(blendColor, fast::clamp(_reflect.xyz / float3(nonZeroReflectAlpha), float3(0.0), float3(1.0)), 1.0);
    blendColor = mix(blendColor, _reflect.xyz, float3(_reflect.w));
    blendAlpha = mix(_reflect.w, 1.0, blendAlpha);
#endif
#ifdef USE_SEG
    float seg_opacity = segMaskTexture.sample(segMaskTextureSmplr, in.segCoord).x;
    if (any(fast::clamp(in.segCoord, float2(0.0), float2(1.0)) != in.segCoord))
    {
        seg_opacity = 1.0;
    }
    blendColor = mix(srcColor, blendColor, float3(seg_opacity));
#endif
    out.gl_FragColor = float4(blendColor, 1.0) * blendAlpha;
    return out;
}
