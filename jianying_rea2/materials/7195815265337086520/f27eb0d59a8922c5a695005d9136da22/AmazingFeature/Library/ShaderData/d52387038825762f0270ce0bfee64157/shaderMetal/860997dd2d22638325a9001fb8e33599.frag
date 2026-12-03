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
    float2 u_Offset;
    float u_Flag;
};

struct main0_out
{
    float4 gl_FragColor [[color(0)]];
};

struct main0_in
{
    float2 uv0 [[user(uv0)]];
};

fragment main0_out main0(main0_in in [[stage_in]], constant buffer_t& buffer, texture2d<float> u_InputTex1 [[texture(0)]], texture2d<float> u_InputTex2 [[texture(1)]], sampler u_InputTex1Smplr [[sampler(0)]], sampler u_InputTex2Smplr [[sampler(1)]])
{
    main0_out out = {};
    float2 _80 = abs(mod((float2(in.uv0.x, in.uv0.y) - buffer.u_Offset) + float2(1.0), float2(2.0)) - float2(1.0));
    out.gl_FragColor = mix(u_InputTex1.sample(u_InputTex1Smplr, _80), u_InputTex2.sample(u_InputTex2Smplr, _80), float4(buffer.u_Flag));
    return out;
}

