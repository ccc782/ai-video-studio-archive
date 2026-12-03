#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

struct buffer_t
{
    float alpha;
    float curalpha;
};

struct main0_out
{
    float4 gl_FragColor [[color(0)]];
};

struct main0_in
{
    float2 fTexCoord [[user(fTexCoord)]];
};

fragment main0_out main0(main0_in in [[stage_in]], constant buffer_t& buffer, texture2d<float> _MainTex [[texture(0)]], sampler _MainTexSmplr [[sampler(0)]])
{
    main0_out out = {};
    float4 c = float4(0.0);
    c = _MainTex.sample(_MainTexSmplr, in.fTexCoord);
    c *= buffer.alpha;
    float mixalpha = ((smoothstep(0.0, 0.0199999995529651641845703125, in.fTexCoord.x) * (1.0 - smoothstep(0.980000019073486328125, 1.0, in.fTexCoord.x))) * smoothstep(0.0, 0.0199999995529651641845703125, in.fTexCoord.y)) * (1.0 - smoothstep(0.980000019073486328125, 1.0, in.fTexCoord.y));
    out.gl_FragColor = c * buffer.curalpha;
    return out;
}

