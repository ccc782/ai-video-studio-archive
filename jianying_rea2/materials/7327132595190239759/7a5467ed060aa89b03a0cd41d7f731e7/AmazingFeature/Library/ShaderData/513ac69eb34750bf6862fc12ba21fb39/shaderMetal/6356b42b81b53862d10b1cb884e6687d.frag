#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

struct buffer_t
{
    float bulge_height;
    float pinning;
    float4 u_ScreenParams;
};

struct main0_out
{
    float4 gl_FragColor [[color(0)]];
};

struct main0_in
{
    float2 uv0 [[user(uv0)]];
};

fragment main0_out main0(main0_in in [[stage_in]], constant buffer_t& buffer, texture2d<float> mainTex [[texture(0)]], sampler mainTexSmplr [[sampler(0)]])
{
    main0_out out = {};
    float2 _223 = in.uv0 - float2(0.5);
    float _320;
    if (buffer.pinning > 0.5)
    {
        float _244 = (0.00999999977648258209228515625 * buffer.u_ScreenParams.x) / buffer.u_ScreenParams.y;
        _320 = fast::min(fast::min(fast::min(fast::min(1.0, smoothstep(_244, _244 * 5.0, in.uv0.x)), smoothstep(1.0 - _244, fma(-_244, 5.0, 1.0), in.uv0.x)), smoothstep(0.00999999977648258209228515625, 0.04999999701976776123046875, in.uv0.y)), smoothstep(0.9900000095367431640625, 0.949999988079071044921875, in.uv0.y));
    }
    else
    {
        _320 = 1.0;
    }
    out.gl_FragColor = mainTex.sample(mainTexSmplr, ((_223 + ((_223 * (2.0 - length(_223))) * mix(0.0, -buffer.bulge_height, pow(_320 * smoothstep(0.999000012874603271484375, 1.00100004673004150390625, 1.0), 0.5)))) + float2(0.5)));
    return out;
}

