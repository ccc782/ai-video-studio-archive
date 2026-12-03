#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

struct buffer_t
{
    int u_convertAlpha;
    float u_opacity;
};

struct main0_out
{
    float4 o_fragColor [[color(0)]];
};

struct main0_in
{
    float2 fTexCoord [[user(locn0)]];
};

fragment main0_out main0(main0_in in [[stage_in]], constant buffer_t& buffer, texture2d<float> u_seqTexture [[texture(0)]], sampler u_seqTextureSmplr [[sampler(0)]])
{
    main0_out out = {};
    float4 _t0 = u_seqTexture.sample(u_seqTextureSmplr, in.fTexCoord);
    if (buffer.u_convertAlpha == 1)
    {
        float _36 = in.fTexCoord.x * 0.5;
        float3 _44 = u_seqTexture.sample(u_seqTextureSmplr, float2(0.5 + _36, in.fTexCoord.y)).xyz;
        _t0.x = _44.x;
        _t0.y = _44.y;
        _t0.z = _44.z;
        _t0.w = u_seqTexture.sample(u_seqTextureSmplr, float2(_36, in.fTexCoord.y)).x;
    }
    _t0.w *= buffer.u_opacity;
    out.o_fragColor = _t0;
    return out;
}

