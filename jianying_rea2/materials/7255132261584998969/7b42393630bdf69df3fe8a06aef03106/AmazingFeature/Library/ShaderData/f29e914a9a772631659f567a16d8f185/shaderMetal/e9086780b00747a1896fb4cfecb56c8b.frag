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
    float u_opacity;
};

struct main0_out
{
    float4 gl_FragColor [[color(0)]];
};

struct main0_in
{
    float2 v_uv1 [[user(v_uv1)]];
};

fragment main0_out main0(main0_in in [[stage_in]], constant buffer_t& buffer, texture2d<float> u_base [[texture(0)]], texture2d<float> u_mask [[texture(1)]], sampler u_baseSmplr [[sampler(0)]], sampler u_maskSmplr [[sampler(1)]])
{
    main0_out out = {};
    float2 _79 = mod(in.v_uv1, float2(2.0));
    float2 _97 = mod(float2(in.v_uv1.x, 1.0 - in.v_uv1.y), float2(2.0));
    out.gl_FragColor = u_base.sample(u_baseSmplr, fract(mix(_79, float2(2.0) - _79, step(float2(1.0), _79)))) * (u_mask.sample(u_maskSmplr, fract(mix(_97, float2(2.0) - _97, step(float2(1.0), _97)))).x * buffer.u_opacity);
    return out;
}

