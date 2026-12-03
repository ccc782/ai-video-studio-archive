#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

struct buffer_t
{
    float u_intensity;
};

struct main0_out
{
    float4 gl_FragColor [[color(0)]];
};

struct main0_in
{
    float2 uv0 [[user(uv0)]];
};

fragment main0_out main0(main0_in in [[stage_in]], constant buffer_t& buffer, texture2d<float> inputTex [[texture(0)]], texture2d<float> u_lut [[texture(1)]], sampler inputTexSmplr [[sampler(0)]], sampler u_lutSmplr [[sampler(1)]])
{
    main0_out out = {};
    float4 _151 = inputTex.sample(inputTexSmplr, in.uv0);
    float _176 = _151.w;
    float3 _199 = _151.xyz / float3(_176 + 9.9999997473787516355514526367188e-05);
    float3 _211 = _199 * 63.0;
    float _213 = _211.z;
    float _215 = floor(_213);
    float2 _218 = float2(_215, ceil(_213));
    float2 _221 = floor(_218 * 0.125);
    float4 _248 = (float4(_218 - (_221 * 8.0), _221).xzyw * 0.125) + float4(((_211.xy + float2(0.5)) * 0.001953125).xyxy);
    out.gl_FragColor = float4(mix(_199, mix(u_lut.sample(u_lutSmplr, _248.xy).xyz, u_lut.sample(u_lutSmplr, _248.zw).xyz, float3(_213 - _215)), float3(buffer.u_intensity)), 1.0) * _176;
    return out;
}

