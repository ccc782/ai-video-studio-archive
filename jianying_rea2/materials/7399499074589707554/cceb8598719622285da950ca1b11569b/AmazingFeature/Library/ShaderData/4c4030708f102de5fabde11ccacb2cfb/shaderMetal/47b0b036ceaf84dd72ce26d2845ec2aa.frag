#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

struct buffer_t
{
    float u_Translucency;
    float4 u_EmissiveColor;
};

constant float4 _249 = {};

struct main0_out
{
    float4 gl_FragColor [[color(0)]];
};

struct main0_in
{
    float2 fTexCoord [[user(fTexCoord)]];
    float2 g_vary_ScreenCoord [[user(g_vary_ScreenCoord)]];
};

fragment main0_out main0(main0_in in [[stage_in]], constant buffer_t& buffer, texture2d<float> u_FBOTexture [[texture(0)]], texture2d<float> _MainTex [[texture(1)]], sampler u_FBOTextureSmplr [[sampler(0)]], sampler _MainTexSmplr [[sampler(1)]])
{
    main0_out out = {};
    float4 _105 = _MainTex.sample(_MainTexSmplr, fract(in.fTexCoord));
    float3 _206 = pow(_105.xyz, float3(2.2000000476837158203125));
    float4 _241 = _249;
    _241.x = _206.x;
    float4 _243 = _241;
    _243.y = _206.y;
    float4 _245 = _243;
    _245.z = _206.z;
    float _135 = _105.w;
    float _138 = _135 * buffer.u_Translucency;
    float3 _210 = pow(_245.xyz + buffer.u_EmissiveColor.xyz, float3(0.454545438289642333984375));
    out.gl_FragColor = float4((fma(_210 - float3(1.0), float3(1.0) - u_FBOTexture.sample(u_FBOTextureSmplr, ((in.g_vary_ScreenCoord * 0.5) + float2(0.5))).xyz, float3(1.0)) * _138) + (_210 * fma(-_135, buffer.u_Translucency, 1.0)), _138);
    return out;
}

