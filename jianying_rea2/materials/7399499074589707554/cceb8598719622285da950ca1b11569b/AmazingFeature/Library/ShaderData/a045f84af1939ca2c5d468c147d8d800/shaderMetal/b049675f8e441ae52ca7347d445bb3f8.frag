#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

struct buffer_t
{
    float u_Translucency;
    float4 u_EmissiveColor;
    float u_Length;
};

constant float4 _241 = {};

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
    float2 _54 = fract(in.fTexCoord * float2(1.0, 5.0));
    float2 _239;
    if (floor(in.fTexCoord.y * 5.0) < 0.5)
    {
        float2 _228 = _54;
        _228.y = 0.949999988079071044921875 * _54.y;
        _239 = _228;
    }
    else
    {
        float2 _231 = _54;
        _231.y = fma(0.89999997615814208984375, _54.y, 0.0500000007450580596923828125);
        _239 = _231;
    }
    float4 _109 = _MainTex.sample(_MainTexSmplr, _239);
    float3 _221 = pow(_109.xyz, float3(2.2000000476837158203125));
    float4 _233 = _241;
    _233.x = _221.x;
    float4 _235 = _233;
    _235.y = _221.y;
    float4 _237 = _235;
    _237.z = _221.z;
    out.gl_FragColor = float4(pow(_237.xyz + buffer.u_EmissiveColor.xyz, float3(0.454545438289642333984375)), _109.w * buffer.u_Translucency) * smoothstep(buffer.u_Length + 0.0199999995529651641845703125, buffer.u_Length - 0.0199999995529651641845703125, in.fTexCoord.y);
    return out;
}

