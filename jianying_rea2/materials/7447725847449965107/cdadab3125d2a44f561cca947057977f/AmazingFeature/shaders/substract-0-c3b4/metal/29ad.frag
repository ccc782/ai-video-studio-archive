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

fragment main0_out main0(main0_in in [[stage_in]], texture2d<float> u_inputTex [[texture(0)]], texture2d<float> u_blurTex [[texture(1)]], sampler u_inputTexSmplr [[sampler(0)]], sampler u_blurTexSmplr [[sampler(1)]])
{
    main0_out out = {};
    float4 inColor = u_inputTex.sample(u_inputTexSmplr, in.uv0);
    float4 blurColor = u_blurTex.sample(u_blurTexSmplr, in.uv0);
    float4 diffColor = (inColor - blurColor) * 7.070000171661376953125;
    diffColor = fast::min(diffColor * diffColor, float4(1.0));
    out.gl_FragColor = float4(fast::clamp(((inColor.xyz - blurColor.xyz) * 0.5) + float3(0.5), float3(0.0), float3(1.0)), ((diffColor.x + diffColor.y) + diffColor.z) * 0.33329999446868896484375);
    return out;
}

