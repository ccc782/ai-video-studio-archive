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
    float2 u_ScreenParams;
    float2 u_Amount;
    float u_Exposure;
    float u_GrayCorrection;
};

struct main0_out
{
    float4 gl_FragColor [[color(0)]];
};

struct main0_in
{
    float2 uv0 [[user(uv0)]];
};

fragment main0_out main0(main0_in in [[stage_in]], constant buffer_t& buffer, texture2d<float> u_RT1 [[texture(0)]], texture2d<float> u_RT3 [[texture(1)]], sampler u_RT1Smplr [[sampler(0)]], sampler u_RT3Smplr [[sampler(1)]])
{
    main0_out out = {};
    float4 _93 = u_RT1.sample(u_RT1Smplr, float2(in.uv0.x, 1.0 - in.uv0.y));
    float _121 = fast::max(buffer.u_Exposure, 0.0);
    float4 _137 = u_RT3.sample(u_RT3Smplr, abs(mod((in.uv0 + ((float2(fma(fma(_93.w, 6.0308629201699659461155533790588e-08, fma(_93.z, 1.5378700481960549950599670410156e-05, fma(_93.y, 0.0039215688593685626983642578125, _93.x))), 2.0, -1.0)) * buffer.u_Amount) / ((float2(1080.0) * buffer.u_ScreenParams) / float2(fast::min(buffer.u_ScreenParams.x, buffer.u_ScreenParams.y))))) + float2(1.0), float2(2.0)) - float2(1.0))) * (fast::max(pow(_121 * 0.263000011444091796875, 2.9200000762939453125) + pow(_121 * 0.3400000035762786865234375, 0.920000016689300537109375), 0.0) + 1.0);
    out.gl_FragColor = float4(pow(_137.xyz, float3(1.0 / buffer.u_GrayCorrection)), _137.w);
    return out;
}

