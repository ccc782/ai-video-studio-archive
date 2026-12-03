#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

struct main0_out
{
    float4 gl_FragColor [[color(0)]];
};

struct main0_in
{
    float2 v_src_uv [[user(v_src_uv)]];
};

fragment main0_out main0(main0_in in [[stage_in]], texture2d<float> u_video [[texture(0)]], sampler u_videoSmplr [[sampler(0)]])
{
    main0_out out = {};
    out.gl_FragColor = float4(u_video.sample(u_videoSmplr, in.v_src_uv).xyz, 1.0);
    return out;
}

