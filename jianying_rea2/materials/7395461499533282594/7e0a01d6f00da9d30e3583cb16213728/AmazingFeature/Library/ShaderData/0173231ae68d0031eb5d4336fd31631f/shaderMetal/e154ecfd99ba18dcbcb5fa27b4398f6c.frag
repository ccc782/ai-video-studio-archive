#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

struct buffer_t
{
    float2 pos;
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

fragment main0_out main0(main0_in in [[stage_in]], constant buffer_t& buffer, texture2d<float> inputImageTexture [[texture(0)]], texture2d<float> originInput [[texture(1)]], sampler inputImageTextureSmplr [[sampler(0)]], sampler originInputSmplr [[sampler(1)]])
{
    main0_out out = {};
    float2 _125 = float2(in.uv.x - buffer.pos.x, in.uv.y - buffer.pos.y) * (1.0 / (1.0 + buffer.intensity));
    out.gl_FragColor = originInput.sample(originInputSmplr, (in.uv + ((float2(_125.x + buffer.pos.x, _125.y + buffer.pos.y) - in.uv) * inputImageTexture.sample(inputImageTextureSmplr, in.uv).x)));
    return out;
}

