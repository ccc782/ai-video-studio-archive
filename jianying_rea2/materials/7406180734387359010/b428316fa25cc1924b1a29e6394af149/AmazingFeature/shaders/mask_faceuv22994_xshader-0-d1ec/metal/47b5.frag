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
};

static inline __attribute__((always_inline))
float4 textureFromInput(texture2d<float> u_FBOTexture, sampler u_FBOTextureSmplr, thread float2& texCoord)
{
    float4 result = u_FBOTexture.sample(u_FBOTextureSmplr, texCoord);
    return result;
}

static inline __attribute__((always_inline))
float blendSoftLight(thread const float& base, thread const float& blend)
{
    return (blend < 0.5) ? ((2.0 * base) * blend) + ((base * base) * (1.0 - (2.0 * blend))) : (sqrt(base) * ((2.0 * blend) - 1.0)) + ((2.0 * base) * (1.0 - blend));
}

static inline __attribute__((always_inline))
float3 blendSoftLight(thread const float3& base, thread const float3& blend)
{
    return float3(blendSoftLight(base.r, blend.r), blendSoftLight(base.g, blend.g), blendSoftLight(base.b, blend.b));
}

fragment main0_out main0(main0_in in [[stage_in]], constant buffer_t& buffer, texture2d<float> u_FBOTexture [[texture(0)]], texture2d<float> sucaiImageTexture [[texture(1)]], sampler u_FBOTextureSmplr [[sampler(0)]], sampler sucaiImageTextureSmplr [[sampler(1)]])
{
    main0_out out = {};
    float4 src = textureFromInput(u_FBOTexture, u_FBOTextureSmplr, in.texCoord);
    if (src.a > 0.0)
    {
        src.rgb = src.rgb / float3(src.a);
    }
    float4 sucai = sucaiImageTexture.sample(sucaiImageTextureSmplr, in.sucaiTexCoord);
    float3 color = blendSoftLight(src.rgb, fast::clamp(sucai.rgb * (1.0 / sucai.a), float3(0.0), float3(1.0)));
    float alpha = abs(fast::clamp(sucai.r * (1.0 / sucai.a), 0.0, 1.0) - 0.5);
    alpha = fast::clamp((alpha - 2.0/255.0) * 32.0, 0.0, 1.0);
    alpha *= (buffer.intensity * buffer.opacity);
    color *= alpha;
    out.gl_FragColor = float4(color, alpha) * src.a;
    return out;
}

