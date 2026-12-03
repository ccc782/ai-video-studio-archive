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

struct main0_out
{
    float4 gl_FragColor [[color(0)]];
};

struct main0_in
{
    float2 v_uv_0 [[user(v_uv_0)]];
    float2 v_uv_1 [[user(v_uv_1)]];
    float2 v_uv_2 [[user(v_uv_2)]];
    float2 v_uv_3 [[user(v_uv_3)]];
    float2 v_uv_4 [[user(v_uv_4)]];
    float2 v_uv_5 [[user(v_uv_5)]];
    float2 v_uv_6 [[user(v_uv_6)]];
    float2 v_uv_7 [[user(v_uv_7)]];
    float2 v_uv_8 [[user(v_uv_8)]];
};

fragment main0_out main0(main0_in in [[stage_in]], texture2d<float> u_blurA3 [[texture(0)]], sampler u_blurA3Smplr [[sampler(0)]])
{
    main0_out out = {};
    spvUnsafeArray<float2, 9> v_uv = {};
    v_uv[0] = in.v_uv_0;
    v_uv[1] = in.v_uv_1;
    v_uv[2] = in.v_uv_2;
    v_uv[3] = in.v_uv_3;
    v_uv[4] = in.v_uv_4;
    v_uv[5] = in.v_uv_5;
    v_uv[6] = in.v_uv_6;
    v_uv[7] = in.v_uv_7;
    v_uv[8] = in.v_uv_8;
    float2 _134 = mod(v_uv[0], float2(2.0));
    float2 _150 = mod(v_uv[1], float2(2.0));
    float2 _166 = mod(v_uv[2], float2(2.0));
    float2 _182 = mod(v_uv[3], float2(2.0));
    float2 _198 = mod(v_uv[4], float2(2.0));
    float2 _214 = mod(v_uv[5], float2(2.0));
    float2 _230 = mod(v_uv[6], float2(2.0));
    float2 _246 = mod(v_uv[7], float2(2.0));
    float2 _262 = mod(v_uv[8], float2(2.0));
    out.gl_FragColor = ((((((((u_blurA3.sample(u_blurA3Smplr, fract(mix(_134, float2(2.0) - _134, step(float2(1.0), _134)))) * 0.1335709989070892333984375) + (u_blurA3.sample(u_blurA3Smplr, fract(mix(_150, float2(2.0) - _150, step(float2(1.0), _150)))) * 0.23330800235271453857421875)) + (u_blurA3.sample(u_blurA3Smplr, fract(mix(_166, float2(2.0) - _166, step(float2(1.0), _166)))) * 0.23330800235271453857421875)) + (u_blurA3.sample(u_blurA3Smplr, fract(mix(_182, float2(2.0) - _182, step(float2(1.0), _182)))) * 0.1359280049800872802734375)) + (u_blurA3.sample(u_blurA3Smplr, fract(mix(_198, float2(2.0) - _198, step(float2(1.0), _198)))) * 0.1359280049800872802734375)) + (u_blurA3.sample(u_blurA3Smplr, fract(mix(_214, float2(2.0) - _214, step(float2(1.0), _214)))) * 0.0513829998672008514404296875)) + (u_blurA3.sample(u_blurA3Smplr, fract(mix(_230, float2(2.0) - _230, step(float2(1.0), _230)))) * 0.0513829998672008514404296875)) + (u_blurA3.sample(u_blurA3Smplr, fract(mix(_246, float2(2.0) - _246, step(float2(1.0), _246)))) * 0.01259499974548816680908203125)) + (u_blurA3.sample(u_blurA3Smplr, fract(mix(_262, float2(2.0) - _262, step(float2(1.0), _262)))) * 0.01259499974548816680908203125);
    return out;
}

