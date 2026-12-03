#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

struct main0_out
{
    float4 gl_FragColor [[color(0)]];
};

struct main0_in
{
    float2 v_uv [[user(v_uv)]];
};

fragment main0_out main0(main0_in in [[stage_in]], texture2d<float> u_texR [[texture(0)]], texture2d<float> u_texG [[texture(1)]], texture2d<float> u_texB [[texture(2)]], sampler u_texRSmplr [[sampler(0)]], sampler u_texGSmplr [[sampler(1)]], sampler u_texBSmplr [[sampler(2)]])
{
    main0_out out = {};
    float4 _19 = u_texR.sample(u_texRSmplr, in.v_uv);
    float4 _24 = u_texG.sample(u_texGSmplr, in.v_uv);
    float4 _29 = u_texB.sample(u_texBSmplr, in.v_uv);
    out.gl_FragColor = float4(_19.x, _24.y, _29.z, fast::max(fast::max(_19.w, _24.w), _29.w));
    return out;
}

