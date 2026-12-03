#pragma clang diagnostic ignored "-Wmissing-prototypes"

#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

// Implementation of the GLSL mod() function, which is slightly different than Metal fmod()
template<typename Tx, typename Ty>
inline Tx mod(Tx x, Ty y)
{
    return x - y * floor(x / y);
}

struct buffer_t
{
    float u_Intensity;
    float u_Offset;
    float u_GrayscaleCorrect;
    float shadow_offset;
    float alpha1;
    float alpha2;
    float shadow_alpha;
    float u_Alpha;
};

struct main0_out
{
    float4 gl_FragColor [[color(0)]];
};

struct main0_in
{
    float2 uv0 [[user(uv0)]];
};

fragment main0_out main0(main0_in in [[stage_in]], constant buffer_t& buffer, texture2d<float> frontTex [[texture(0)]], texture2d<float> backTex [[texture(1)]], texture2d<float> backShadowTex [[texture(2)]], texture2d<float> anjiaoTex [[texture(3)]], texture2d<float> _MainTex [[texture(4)]], sampler frontTexSmplr [[sampler(0)]], sampler backTexSmplr [[sampler(1)]], sampler backShadowTexSmplr [[sampler(2)]], sampler anjiaoTexSmplr [[sampler(3)]], sampler _MainTexSmplr [[sampler(4)]])
{
    main0_out out = {};
    float _236 = step(0.0, in.uv0.x) * step(in.uv0.x, 1.0);
    float4 _121 = backTex.sample(backTexSmplr, in.uv0) * ((_236 * step(0.0, in.uv0.y)) * step(in.uv0.y, 1.0));
    float4 _137 = backShadowTex.sample(backShadowTexSmplr, float2(in.uv0.x - buffer.shadow_offset, in.uv0.y + buffer.shadow_offset));
    float _148 = 1.0 - in.uv0.y;
    float2 _310 = in.uv0;
    _310.y = _148;
    float _261 = (_236 * step(0.0, _148)) * step(_148, 1.0);
    float4 _161 = (anjiaoTex.sample(anjiaoTexSmplr, _310) * _261) * buffer.alpha1;
    float4 _173 = (_MainTex.sample(_MainTexSmplr, _310) * _261) * buffer.alpha2;
    float4 _203 = mix(mix(mix(mix(frontTex.sample(frontTexSmplr, abs(mod(in.uv0 + float2(1.0), float2(2.0)) - float2(1.0))), _137, float4(_137.w * buffer.shadow_alpha)), _121, float4(_121.w)), _161, float4(_161.w)), _173, float4(_173.w));
    out.gl_FragColor = pow(mix(_203, pow((pow(_203, float4(0.4545454680919647216796875)) * pow(0.75, -buffer.u_Intensity)) + float4(buffer.u_Offset), float4(1.0 / buffer.u_GrayscaleCorrect)), float4(buffer.u_Alpha)), float4(2.2000000476837158203125));
    return out;
}

