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
};

fragment main0_out main0(main0_in in [[stage_in]], texture2d<float> u_tex [[texture(0)]], sampler u_texSmplr [[sampler(0)]])
{
    main0_out out = {};
    float2 _56 = mod(in.v_uv1, float2(2.0));
    out.gl_FragColor = u_tex.sample(u_texSmplr, fract(mix(_56, float2(2.0) - _56, step(float2(1.0), _56))));
    return out;
}

