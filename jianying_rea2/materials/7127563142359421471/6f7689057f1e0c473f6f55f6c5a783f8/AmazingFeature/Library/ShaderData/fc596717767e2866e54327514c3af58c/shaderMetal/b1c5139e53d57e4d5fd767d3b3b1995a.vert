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
    float2 u_ScreenParams;
    float3 move_info;
    float3 rotation_info;
    float3 scale_info;
};

struct main0_out
{
    float2 fTexCoord [[user(fTexCoord)]];
    float4 gl_Position [[position]];
};

struct main0_in
{
    float3 attPosition [[attribute(0)]];
    float2 attUV [[attribute(1)]];
};

vertex main0_out main0(main0_in in [[stage_in]], constant buffer_t& buffer)
{
    main0_out out = {};
    float _269 = radians(buffer.rotation_info.x);
    float _272 = radians(buffer.rotation_info.y);
    float _275 = radians(buffer.rotation_info.z);
    float _277 = sin(_269);
    float _279 = cos(_269);
    float _281 = sin(_272);
    float _283 = cos(_272);
    float _285 = sin(_275);
    float _287 = cos(_275);
    float _296 = _277 * _281;
    float _305 = _279 * _281;
    out.gl_Position = (float4x4(float4(1.73205089569091796875 / ((buffer.u_ScreenParams.x / buffer.u_ScreenParams.y) + 9.9999999747524270787835121154785e-07), 0.0, 0.0, 0.0), float4(0.0, 1.73205089569091796875, 0.0, 0.0), float4(0.0, 0.0, -1.00019991397857666015625, -1.0), float4(0.0, 0.0, -0.20002000033855438232421875, 0.0)) * ((float4x4(float4(1.0, 0.0, 0.0, 0.0), float4(0.0, 1.0, 0.0, 0.0), float4(0.0, 0.0, 1.0, 0.0), float4(buffer.move_info, 1.0)) * float4x4(float4(_283 * _287, fma(_279, _285, _296 * _287), fma(_277, _285, -(_305 * _287)), 0.0), float4((-_283) * _285, fma(_279, _287, -(_296 * _285)), fma(_277, _287, _305 * _285), 0.0), float4(_281, (-_277) * _283, _279 * _283, 0.0), float4(0.0, 0.0, 0.0, 1.0))) * float4x4(float4(buffer.scale_info.x, 0.0, 0.0, 0.0), float4(0.0, buffer.scale_info.y, 0.0, 0.0), float4(0.0, 0.0, buffer.scale_info.z, 0.0), float4(0.0, 0.0, 0.0, 1.0)))) * float4(in.attPosition, 1.0);
    out.fTexCoord = in.attUV;
    out.fTexCoord.y = out.fTexCoord.y;
    out.gl_Position.z = (out.gl_Position.z + out.gl_Position.w) * 0.5;       // Adjust clip-space for Metal
    return out;
}

