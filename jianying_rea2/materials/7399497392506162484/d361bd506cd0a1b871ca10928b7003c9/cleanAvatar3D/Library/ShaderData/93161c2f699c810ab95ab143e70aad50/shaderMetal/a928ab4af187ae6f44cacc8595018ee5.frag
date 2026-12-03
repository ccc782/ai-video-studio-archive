#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

struct buffer_t
{
    float blackSmooth;
};

struct main0_out
{
    float4 gl_FragColor [[color(0)]];
};

struct main0_in
{
    float2 uv0 [[user(uv0)]];
};

fragment main0_out main0(main0_in in [[stage_in]], constant buffer_t& buffer, texture2d<float> mainTexture [[texture(0)]], texture2d<float> inputTex [[texture(1)]], sampler mainTextureSmplr [[sampler(0)]], sampler inputTexSmplr [[sampler(1)]])
{
    main0_out out = {};
    float4 _19 = mainTexture.sample(mainTextureSmplr, in.uv0);
    float3 _34 = mix(_19.xyz, float3(0.0), float3(buffer.blackSmooth));
    float4 _61 = _19;
    _61.x = _34.x;
    float4 _63 = _61;
    _63.y = _34.y;
    float4 _65 = _63;
    _65.z = _34.z;
    out.gl_FragColor = fma(_65 - float4(1.0), float4(1.0) - inputTex.sample(inputTexSmplr, in.uv0), float4(1.0));
    return out;
}

