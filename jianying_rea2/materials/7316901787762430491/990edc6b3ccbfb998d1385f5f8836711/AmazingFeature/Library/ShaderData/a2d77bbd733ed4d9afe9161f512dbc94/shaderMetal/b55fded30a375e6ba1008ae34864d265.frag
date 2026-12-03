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

struct main0_out
{
    float4 gl_FragColor [[color(0)]];
};

struct main0_in
{
    float2 v_uv1 [[user(v_uv1)]];
    float2 v_uv2 [[user(v_uv2)]];
};

fragment main0_out main0(main0_in in [[stage_in]], texture2d<float> u_tex1 [[texture(0)]], texture2d<float> u_tex2 [[texture(1)]], sampler u_tex1Smplr [[sampler(0)]], sampler u_tex2Smplr [[sampler(1)]])
{
    main0_out out = {};
    float2 _98 = mod(in.v_uv1, float2(2.0));
    float2 _121 = step(float2(0.0), in.v_uv2) * step(in.v_uv2, float2(1.0));
    float4 _128 = (u_tex2.sample(u_tex2Smplr, in.v_uv2) * _121.x) * _121.y;
    out.gl_FragColor = _128 + (u_tex1.sample(u_tex1Smplr, fract(mix(_98, float2(2.0) - _98, step(float2(1.0), _98)))) * (1.0 - _128.w));
    return out;
}

