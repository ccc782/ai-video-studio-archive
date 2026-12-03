#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

struct main0_out
{
    float4 gl_FragColor [[color(0)]];
};

struct main0_in
{
    float2 uv0 [[user(uv0)]];
};

fragment main0_out main0(main0_in in [[stage_in]], texture2d<float> u_inputTexture [[texture(0)]], sampler u_inputTextureSmplr [[sampler(0)]])
{
    main0_out out = {};
    float2 uvmask = step(float2(0.0), in.uv0) - step(float2(1.0), in.uv0);
    float inside_picture = uvmask.x * uvmask.y;
    float4 bg_color = float4(0.0);
    float4 texture2D_color = u_inputTexture.sample(u_inputTextureSmplr, in.uv0);
    out.gl_FragColor = mix(bg_color, texture2D_color, float4(inside_picture));
    return out;
}

