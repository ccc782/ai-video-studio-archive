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
float3 blendMultiply(thread const float3& base, thread const float3& blend)
{
    return base * blend;
}

fragment main0_out main0(main0_in in [[stage_in]], 
                         constant buffer_t& buffer, 
                         texture2d<float> u_FBOTexture [[texture(0)]], 
                         texture2d<float> sucaiImageTexture [[texture(1)]], 
#ifdef USE_SEG
                         texture2d<float> segMaskTexture [[texture(2)]], 
#endif
                         sampler u_FBOTextureSmplr [[sampler(0)]], 
                         sampler sucaiImageTextureSmplr [[sampler(1)]]
#ifdef USE_SEG
                         , sampler segMaskTextureSmplr [[sampler(2)]]
#endif
)
{
    main0_out out = {};
    float4 src = u_FBOTexture.sample(u_FBOTextureSmplr, in.texCoord);
    float4 sucai = sucaiImageTexture.sample(sucaiImageTextureSmplr, in.sucaiTexCoord);
    float4 inputimage = src;
    float3 param = src.xyz;
    float3 param_1 = fast::clamp(sucai.xyz * (1.0 / sucai.w), float3(0.0), float3(1.0));
    float3 color = blendMultiply(param, param_1);
#ifdef USE_SEG
    float seg_opacity = segMaskTexture.sample(segMaskTextureSmplr, in.segCoord).x;
    if (any(fast::clamp(in.segCoord, float2(0.0), float2(1.0)) != in.segCoord))
    {
        seg_opacity = 1.0;
    }
    color = mix(inputimage.xyz, color, float3(seg_opacity));
#endif

#ifdef BLENDFUN_USEABLE
    float alpha = (sucai.w * buffer.intensity) * buffer.opacity;
    color *= alpha;
    out.gl_FragColor = float4(color, alpha);
    return out;
#else 
    // Effectfangan
    float alpha = sucai.w * buffer.intensity;
    color = mix(inputimage.xyz, color, sucai.w);
    color = mix(inputimage.xyz, color, buffer.intensity * buffer.opacity);
    out.gl_FragColor = float4(color, 1.0);
    return out;
#endif
}

