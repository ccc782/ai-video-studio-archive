#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

struct buffer_t
{
    float u_threshold;
    float u_smoothness;
    float u_feather;
    float4 u_ScreenParams;
};

struct main0_out
{
    float4 o_fragColor [[color(0)]];
};

struct main0_in
{
    float2 v_uv [[user(locn0)]];
};

fragment main0_out main0(main0_in in [[stage_in]], constant buffer_t& buffer, texture2d<float> u_mask [[texture(0)]], sampler u_maskSmplr [[sampler(0)]])
{
    main0_out out = {};
    float _t0 = u_mask.sample(u_maskSmplr, in.v_uv).x;
    if (any(fast::clamp(in.v_uv, float2(0.0), float2(1.0)) != in.v_uv))
    {
        _t0 = 0.0;
    }
    _t0 = smoothstep(buffer.u_threshold - buffer.u_smoothness, buffer.u_threshold + buffer.u_smoothness, _t0);
    if (buffer.u_feather > 0.0)
    {
        float2 _59 = float2(1.0) / buffer.u_ScreenParams.xy;
        float _t2 = 0.0;
        for (int _t3 = -1; _t3 <= 1; _t3++)
        {
            for (int _t4 = -1; _t4 <= 1; _t4++)
            {
                _t2 += u_mask.sample(u_maskSmplr, (in.v_uv + ((float2(float(_t3), float(_t4)) * _59) * buffer.u_feather))).x;
            }
        }
        float _104 = _t2;
        float _105 = _104 / 9.0;
        _t2 = _105;
        _t0 = mix(_t0, _105, buffer.u_feather);
    }
    out.o_fragColor = float4(1.0) * _t0;
    return out;
}

