#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

struct buffer_t
{
    float fade;
};

struct main0_out
{
    float4 gl_FragColor [[color(0)]];
};

struct main0_in
{
    float2 uv0 [[user(uv0)]];
};

fragment main0_out main0(main0_in in [[stage_in]], constant buffer_t& buffer, texture2d<float> input1tex [[texture(0)]], texture2d<float> input2tex [[texture(1)]], sampler input1texSmplr [[sampler(0)]], sampler input2texSmplr [[sampler(1)]])
{
    main0_out out = {};
    float4 _22 = input1tex.sample(input1texSmplr, in.uv0);
    float _37 = dot(_22.xyz, float3(0.2989999949932098388671875, 0.578000009059906005859375, 0.114000000059604644775390625));
    out.gl_FragColor = mix(input2tex.sample(input2texSmplr, in.uv0), _22, float4(smoothstep(_37, fast::min(_37 + 0.569999992847442626953125, 1.0), buffer.fade)));
    return out;
}

