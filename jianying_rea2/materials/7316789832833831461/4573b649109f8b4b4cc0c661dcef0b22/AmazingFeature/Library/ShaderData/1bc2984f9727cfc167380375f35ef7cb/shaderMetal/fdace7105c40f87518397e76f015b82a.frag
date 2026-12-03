#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

struct main0_out
{
    float4 gl_FragColor [[color(0)]];
};

struct main0_in
{
    float2 v_uvA [[user(v_uvA)]];
    float2 v_uvB [[user(v_uvB)]];
    float2 v_uv1 [[user(v_uv1)]];
};

fragment main0_out main0(main0_in in [[stage_in]], texture2d<float> u_texA [[texture(0)]], texture2d<float> u_texB [[texture(1)]], texture2d<float> u_mask [[texture(2)]], texture2d<float> u_light [[texture(3)]], sampler u_texASmplr [[sampler(0)]], sampler u_texBSmplr [[sampler(1)]], sampler u_maskSmplr [[sampler(2)]], sampler u_lightSmplr [[sampler(3)]])
{
    main0_out out = {};
    float4 _1088 = mix(u_texB.sample(u_texBSmplr, in.v_uvB), u_texA.sample(u_texASmplr, in.v_uvA), float4(u_mask.sample(u_maskSmplr, in.v_uv1).x));
    float _1188 = _1088.w;
    out.gl_FragColor = float4(fast::min(u_light.sample(u_lightSmplr, in.v_uv1).xyz + (_1088.xyz / float3(_1188 + 9.9999997473787516355514526367188e-05)), float3(1.0)), 1.0) * _1188;
    return out;
}

