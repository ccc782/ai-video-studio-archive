#pragma clang diagnostic ignored "-Wmissing-prototypes"
#pragma clang diagnostic ignored "-Wmissing-braces"

#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

template<typename T, size_t Num>
struct spvUnsafeArray
{
    T elements[Num ? Num : 1];
    
    thread T& operator [] (size_t pos) thread
    {
        return elements[pos];
    }
    constexpr const thread T& operator [] (size_t pos) const thread
    {
        return elements[pos];
    }
    
    device T& operator [] (size_t pos) device
    {
        return elements[pos];
    }
    constexpr const device T& operator [] (size_t pos) const device
    {
        return elements[pos];
    }
    
    constexpr const constant T& operator [] (size_t pos) const constant
    {
        return elements[pos];
    }
    
    threadgroup T& operator [] (size_t pos) threadgroup
    {
        return elements[pos];
    }
    constexpr const threadgroup T& operator [] (size_t pos) const threadgroup
    {
        return elements[pos];
    }
};

// Implementation of the GLSL mod() function, which is slightly different than Metal fmod()
template<typename Tx, typename Ty>
inline Tx mod(Tx x, Ty y)
{
    return x - y * floor(x / y);
}

struct buffer_t
{
    float2 u_screen_size;
    float2 u_sprite_size;
    spvUnsafeArray<float3, 243> u_matrices0;
    spvUnsafeArray<float, 81> u_opacity1;
    spvUnsafeArray<float3, 243> u_matrices1;
};

struct main0_out
{
    float4 o_fragColor [[color(0)]];
};

struct main0_in
{
    float2 v_uv [[user(locn0)]];
};

static inline __attribute__((always_inline))
float4 _f0(texture2d<float> _p0, sampler _p0Smplr, thread float2& _p1)
{
    _p1 = mod(_p1, float2(2.0));
    _p1 = mix(_p1, float2(2.0) - _p1, step(float2(1.0), _p1));
    return _p0.sample(_p0Smplr, fract(_p1));
}

static inline __attribute__((always_inline))
float _f1(thread const float4& _p0)
{
    return dot(_p0.xyz, float3(0.2989999949932098388671875, 0.58700001239776611328125, 0.114000000059604644775390625));
}

fragment main0_out main0(main0_in in [[stage_in]], constant buffer_t& buffer, texture2d<float> u_sprite0 [[texture(0)]], texture2d<float> u_sprite1 [[texture(1)]], sampler u_sprite0Smplr [[sampler(0)]], sampler u_sprite1Smplr [[sampler(1)]])
{
    main0_out out = {};
    float3 _65 = float3(in.v_uv * buffer.u_screen_size, 1.0);
    float2 _70 = float2(1.0) / buffer.u_sprite_size;
    float4 _t2 = float4(0.0);
    float _t3 = 0.0;
    for (int _t4 = 0; _t4 < 80; _t4++)
    {
        int _99 = _t4 * 3;
        float2 param = (float3x3(buffer.u_matrices0[_99], buffer.u_matrices0[_99 + 1], buffer.u_matrices0[_99 + 2]) * _65).xy * _70;
        float4 _140 = _f0(u_sprite0, u_sprite0Smplr, param);
        float4 _149 = _140 * buffer.u_opacity1[_t4];
        float4 param_1 = _149;
        float _153 = _f1(param_1);
        int _157 = _t4 * 3;
        float2 param_2 = (float3x3(buffer.u_matrices1[_157], buffer.u_matrices1[_157 + 1], buffer.u_matrices1[_157 + 2]) * _65).xy * _70;
        float4 _195 = _f0(u_sprite1, u_sprite1Smplr, param_2);
        float4 _200 = _195 * (1.0 - buffer.u_opacity1[_t4]);
        float4 param_3 = _200;
        float _204 = _f1(param_3);
        float _208 = fast::max(_153, _204);
        _t2 = mix(_t2, mix(_149, _200, float4(step(_153, _204))), float4(step(_t3, _208)));
        _t3 = fast::max(_208, _t3);
    }
    out.o_fragColor = _t2;
    return out;
}

