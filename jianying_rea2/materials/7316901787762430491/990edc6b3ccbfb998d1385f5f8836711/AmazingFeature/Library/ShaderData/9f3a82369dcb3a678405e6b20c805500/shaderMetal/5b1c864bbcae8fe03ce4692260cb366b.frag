#pragma clang diagnostic ignored "-Wmissing-prototypes"

#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

// Implementation of the GLSL radians() function
template<typename T>
inline T radians(T d)
{
    return d * T(0.01745329251);
}

struct buffer_t
{
    float2 u_screenSize;
    float2 u_center;
    float u_direction;
    float u_stretch;
};

struct main0_out
{
    float4 gl_FragColor [[color(0)]];
};

struct main0_in
{
    float2 v_uv [[user(v_uv)]];
};

fragment main0_out main0(main0_in in [[stage_in]], constant buffer_t& buffer, texture2d<float> _MainTex [[texture(0)]], sampler _MainTexSmplr [[sampler(0)]])
{
    main0_out out = {};
    float _139 = radians(buffer.u_direction);
    float2 _147 = float2(cos(_139), sin(_139));
    float _153 = dot(fma(in.v_uv, buffer.u_screenSize, -buffer.u_center), _147);
    float2 _192 = mix(in.v_uv * buffer.u_screenSize, fma(in.v_uv, buffer.u_screenSize, -(_147 * (_153 - (((-1.0) + sqrt(fma(4.0 * buffer.u_stretch, _153, 1.0))) / (buffer.u_stretch + buffer.u_stretch))))), float2(step(0.0, _153))) / buffer.u_screenSize;
    out.gl_FragColor = _MainTex.sample(_MainTexSmplr, float2(1.0 - _192.x, _192.y));
    return out;
}

