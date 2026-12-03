#pragma clang diagnostic ignored "-Wmissing-prototypes"

#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

struct buffer_t
{
    float opacity;
    float intensity;
};

struct main0_out
{
    float4 gl_FragColor [[color(0)]];
};

struct main0_in
{
    float2 texCoord [[user(texCoord)]];
    float2 sucaiTexCoord [[user(sucaiTexCoord)]];
    float weight [[user(weight)]];
#ifdef USE_SEG
    float2 segCoord [[user(segCoord)]];
#endif
};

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

static inline __attribute__((always_inline))
float3 ApplyBlendModeNormal(thread const float3& base, thread const float3& blend, thread const float& opacity)
{
    float3 ret = blend;
    return ret;
}

static inline __attribute__((always_inline))
float3 ApplyBlendModeScreen(thread const float3& base, thread const float3& blend, thread const float& opacity)
{
    float3 ret = blend;
#ifdef AMAZING_USE_BLENDMODE_SCREEN
    float3 param = base;
    float3 param_1 = blend;
    float param_2 = opacity;
    ret = BlendScreen(param, param_1, param_2);
#endif
    return ret;
}

fragment main0_out main0(main0_in in [[stage_in]], constant buffer_t& buffer, texture2d<float> inputImageTexture [[texture(0)]], texture2d<float> blendmodeNormalTexture [[texture(1)]], texture2d<float> blendmodeScreenTexture [[texture(2)]], texture2d<float> segMaskTexture [[texture(3)]], sampler inputImageTextureSmplr [[sampler(0)]], sampler blendmodeNormalTextureSmplr [[sampler(1)]], sampler blendmodeScreenTextureSmplr [[sampler(2)]], sampler segMaskTextureSmplr [[sampler(3)]])
{
    main0_out out = {};
    float4 src = inputImageTexture.sample(inputImageTextureSmplr, in.texCoord);
    float nonZeroSrcAlpha = fast::max(9.9999997473787516355514526367188e-05, src.w);
    float3 srcColor = fast::clamp(src.xyz / float3(nonZeroSrcAlpha), float3(0.0), float3(1.0));
    float3 blendColor = srcColor;

#ifdef AMAZING_USE_BLENDMODE_NORMAL_TEXTURE
    float4 normal_sucai = blendmodeNormalTexture.sample(blendmodeNormalTextureSmplr, in.sucaiTexCoord);
    normal_sucai *= fast::clamp(buffer.opacity, 0.0, 1.0);
    float nonZeroNormalSucaiAlpha = fast::max(9.9999997473787516355514526367188e-05, normal_sucai.w);
    float3 param = blendColor;
    float3 param_1 = fast::clamp(normal_sucai.xyz / float3(nonZeroNormalSucaiAlpha), float3(0.0), float3(1.0));
    float param_2 = 1.0;
    float3 _132 = ApplyBlendModeNormal(param, param_1, param_2);
    normal_sucai.x = _132.x;
    normal_sucai.y = _132.y;
    normal_sucai.z = _132.z;
    blendColor = mix(blendColor, normal_sucai.xyz, float3(normal_sucai.w));
#endif

#ifdef AMAZING_USE_BLENDMODE_SCREEN_TEXTURE
    float4 screen_sucai = blendmodeScreenTexture.sample(blendmodeScreenTextureSmplr, in.sucaiTexCoord);
    screen_sucai *= fast::clamp(buffer.opacity, 0.0, 1.0);
    float nonZeroScreenSucaiAlpha = fast::max(9.9999997473787516355514526367188e-05, screen_sucai.w);
    float3 param_3 = blendColor;
    float3 param_4 = fast::clamp(screen_sucai.xyz / float3(nonZeroScreenSucaiAlpha), float3(0.0), float3(1.0));
    float param_5 = 1.0;
    float3 _174 = ApplyBlendModeScreen(param_3, param_4, param_5);
    screen_sucai.x = _174.x;
    screen_sucai.y = _174.y;
    screen_sucai.z = _174.z;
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

    float opacity_ = (buffer.opacity > 0.001000000047497451305389404296875) ? 1.0 : buffer.opacity;
    out.gl_FragColor = float4(mix(srcColor, blendColor, float3((in.weight * buffer.intensity) * opacity_)), 1.0) * src.w;
    return out;
}

