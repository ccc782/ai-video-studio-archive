#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

struct buffer_t
{
    float u_Alpha;
};

struct main0_out
{
    float4 gl_FragColor [[color(0)]];
};

struct main0_in
{
    float2 uv0 [[user(uv0)]];
};

fragment main0_out main0(main0_in in [[stage_in]], constant buffer_t& buffer, texture2d<float> inputTex [[texture(0)]], texture2d<float> filterTex [[texture(1)]], sampler inputTexSmplr [[sampler(0)]], sampler filterTexSmplr [[sampler(1)]])
{
    main0_out out = {};
    float4 _142 = inputTex.sample(inputTexSmplr, in.uv0);
    float _174 = _142.z * 63.0;
    float _176 = floor(_174);
    float _178 = floor(_176 * 0.125);
    float _188 = ceil(_174);
    float _190 = floor(_188 * 0.125);
    float _205 = _142.x;
    float _215 = _142.y;
    out.gl_FragColor = mix(_142, float4(mix(filterTex.sample(filterTexSmplr, float2(fma(0.123046875, _205, fma(fma(-_178, 8.0, _176), 0.125, 0.0009765625)), fma(0.123046875, _215, fma(_178, 0.125, 0.0009765625)))), filterTex.sample(filterTexSmplr, float2(fma(0.123046875, _205, fma(fma(-_190, 8.0, _188), 0.125, 0.0009765625)), fma(0.123046875, _215, fma(_190, 0.125, 0.0009765625)))), float4(fract(_174))).xyz, _142.w), float4(buffer.u_Alpha));
    return out;
}

