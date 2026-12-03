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
    float _28;
    if (blend < 0.5)
    {
        _28 = ((2.0 * base) * blend) + ((base * base) * (1.0 - (2.0 * blend)));
    }
    else
    {
        _28 = (sqrt(base) * ((2.0 * blend) - 1.0)) + ((2.0 * base) * (1.0 - blend));
    }
    return _28;
}

static inline __attribute__((always_inline))
float3 blendSoftLight(thread const float3& base, thread const float3& blend)
{
    float param = base.x;
    float param_1 = blend.x;
    float param_2 = base.y;
    float param_3 = blend.y;
    float param_4 = base.z;
    float param_5 = blend.z;
    return float3(blendSoftLight(param, param_1), blendSoftLight(param_2, param_3), blendSoftLight(param_4, param_5));
}

fragment main0_out main0(main0_in in [[stage_in]], constant buffer_t& buffer, texture2d<float> u_FBOTexture [[texture(0)]], texture2d<float> sucaiImageTexture [[texture(1)]], sampler u_FBOTextureSmplr [[sampler(0)]], sampler sucaiImageTextureSmplr [[sampler(1)]])
{
    main0_out out = {};
    float4 src = textureFromInput(u_FBOTexture, u_FBOTextureSmplr, in.texCoord);
    if (src.w > 0.0)
    {
        float _114 = src.w;
        float4 _115 = src;
        float3 _118 = _115.xyz / float3(_114);
        src.x = _118.x;
        src.y = _118.y;
        src.z = _118.z;
    }
    float4 sucai = sucaiImageTexture.sample(sucaiImageTextureSmplr, in.sucaiTexCoord);
    float3 param = src.xyz;
    float3 param_1 = fast::clamp(sucai.xyz * (1.0 / sucai.w), float3(0.0), float3(1.0));
    float3 color = blendSoftLight(param, param_1);
    float alpha = abs(fast::clamp(sucai.x * (1.0 / sucai.w), 0.0, 1.0) - 0.5);
    alpha = fast::clamp((alpha - 0.007843137718737125396728515625) * 32.0, 0.0, 1.0);
    alpha *= (buffer.intensity * buffer.opacity);
    color *= alpha;
    out.gl_FragColor = float4(color, alpha) * src.w;
    return out;
}

