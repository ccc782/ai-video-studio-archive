#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

struct buffer_t
{
    float Epsilon;
};

struct main0_out
{
    float4 FragColor [[color(0)]];
};

struct main0_in
{
    float2 uv0 [[user(uv0)]];
};

fragment main0_out main0(main0_in in [[stage_in]], constant buffer_t& buffer, texture2d<float> u_albedo [[texture(0)]], sampler u_albedoSmplr [[sampler(0)]])
{
    main0_out out = {};
    float4 _19 = u_albedo.sample(u_albedoSmplr, in.uv0);
    float _30 = _19.x;
    float4 _68 = float4(0.0, 0.0, 0.0, _19.w);
    _68.x = _30 / (_30 + buffer.Epsilon);
    float _41 = _19.y;
    float4 _72 = _68;
    _72.y = _41 / (_41 + buffer.Epsilon);
    float _50 = _19.z;
    float4 _76 = _72;
    _76.z = _50 / (_50 + buffer.Epsilon);
    out.FragColor = fast::clamp(_76, float4(0.0), float4(1.0));
    return out;
}

