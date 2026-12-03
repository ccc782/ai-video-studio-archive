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
    float u_select;
};

struct main0_out
{
    float4 gl_FragColor [[color(0)]];
};

struct main0_in
{
    float2 v_uv [[user(v_uv)]];
};

fragment main0_out main0(main0_in in [[stage_in]], constant buffer_t& buffer, texture2d<float> u_src0 [[texture(0)]], texture2d<float> u_src1 [[texture(1)]], sampler u_src0Smplr [[sampler(0)]], sampler u_src1Smplr [[sampler(1)]])
{
    main0_out out = {};
    float2 _66 = mod(in.v_uv, float2(2.0));
    float2 _76 = fract(mix(_66, float2(2.0) - _66, step(float2(1.0), _66)));
    _76.y = 1.f - _76.y;
    out.gl_FragColor = mix(u_src0.sample(u_src0Smplr, _76), u_src1.sample(u_src1Smplr, _76), float4(buffer.u_select));
    return out;
}

