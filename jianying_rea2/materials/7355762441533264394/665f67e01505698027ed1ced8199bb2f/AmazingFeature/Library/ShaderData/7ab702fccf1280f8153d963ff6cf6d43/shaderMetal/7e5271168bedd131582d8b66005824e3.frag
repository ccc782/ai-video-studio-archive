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
    float u_rotation;
    float u_rotationAxis;
};

struct main0_out
{
    float4 gl_FragColor [[color(0)]];
};

struct main0_in
{
    float2 uv0 [[user(locn0)]];
};

fragment main0_out main0(main0_in in [[stage_in]], constant buffer_t& buffer, texture2d<float> u_inputTex [[texture(0)]], sampler u_inputTexSmplr [[sampler(0)]])
{
    main0_out out = {};
    float2 _147 = in.uv0 - float2(0.5);
    float _150 = tan(buffer.u_rotationAxis + 1.5707962512969970703125);
    float _152 = tan(buffer.u_rotationAxis);
    float _164 = fma(-_152, _147.x, _147.y) / (_150 - _152);
    float2 _222 = float2(_164, _164 * _150);
    float _175 = -buffer.u_rotation;
    float _188 = cos(_175);
    float _190 = sin(_175);
    out.gl_FragColor = u_inputTex.sample(u_inputTexSmplr, abs(mod(((float2x2(float2(_188, -_190), float2(_190, _188)) * (_147 - _222)) + _222) + float2(1.5), float2(2.0)) - float2(1.0)));
    return out;
}

