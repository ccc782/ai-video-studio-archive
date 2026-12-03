#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

struct buffer_t
{
    float iTime;
    float speed;
    int inputWidth;
    float intensity;
};

struct main0_out
{
    float4 gl_FragColor [[color(0)]];
};

struct main0_in
{
    float2 uv [[user(uv)]];
};

fragment main0_out main0(main0_in in [[stage_in]], constant buffer_t& buffer, texture2d<float> inputImageTexture [[texture(0)]], sampler inputImageTextureSmplr [[sampler(0)]])
{
    main0_out out = {};
    float _117 = fma(fract(sin(dot(float2(in.uv.y, floor(buffer.iTime / buffer.speed)), float2(12.98980045318603515625, 78.233001708984375))) * 43758.546875), 2.0, -1.0);
    out.gl_FragColor = float4(inputImageTexture.sample(inputImageTextureSmplr, fract(in.uv + float2((_117 * (step(0.20000000298023223876953125, abs(_117)) * (10.0 / float(buffer.inputWidth)))) * buffer.intensity, 0.0))).xyz, 1.0);
    return out;
}

