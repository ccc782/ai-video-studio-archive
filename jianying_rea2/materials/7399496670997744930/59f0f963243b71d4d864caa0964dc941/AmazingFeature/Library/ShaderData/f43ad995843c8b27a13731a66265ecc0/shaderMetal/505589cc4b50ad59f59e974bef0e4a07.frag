#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

struct buffer_t
{
    float blend_instensity;
};

struct main0_out
{
    float4 gl_FragColor [[color(0)]];
};

struct main0_in
{
    float2 uv0 [[user(uv0)]];
};

fragment main0_out main0(main0_in in [[stage_in]], constant buffer_t& buffer, texture2d<float> inputTex [[texture(0)]], texture2d<float> cacheTex [[texture(1)]], sampler inputTexSmplr [[sampler(0)]], sampler cacheTexSmplr [[sampler(1)]])
{
    main0_out out = {};
    out.gl_FragColor = mix(inputTex.sample(inputTexSmplr, in.uv0), cacheTex.sample(cacheTexSmplr, in.uv0), float4(buffer.blend_instensity));
    return out;
}

