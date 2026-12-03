#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

struct buffer_t
{
    float u_Intensity;
    float u_Offset;
    float u_GrayscaleCorrect;
};

struct main0_out
{
    float4 gl_FragColor [[color(0)]];
};

struct main0_in
{
    float2 uv0 [[user(uv0)]];
};

fragment main0_out main0(main0_in in [[stage_in]], constant buffer_t& buffer, texture2d<float> u_InputTex [[texture(0)]], sampler u_InputTexSmplr [[sampler(0)]])
{
    main0_out out = {};
    float4 _79 = u_InputTex.sample(u_InputTexSmplr, in.uv0);
    float _94 = _79.w;
    out.gl_FragColor = float4(pow(((_79.xyz / float3(_94 + 9.9999997473787516355514526367188e-05)) * pow(0.75, -buffer.u_Intensity)) + float3(buffer.u_Offset), float3(1.0 / buffer.u_GrayscaleCorrect)), 1.0) * _94;
    return out;
}

