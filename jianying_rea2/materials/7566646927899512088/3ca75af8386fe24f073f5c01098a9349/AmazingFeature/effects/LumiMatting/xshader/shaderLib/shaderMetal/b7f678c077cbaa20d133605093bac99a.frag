#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

struct buffer_t
{
    int u_hasBgMask;
    float u_threshold;
    float u_feather;
    float4 u_ScreenParams;
    int u_outputType;
    int u_maskAlpha;
    float3 u_maskColor;
};

struct main0_out
{
    float4 o_fragColor [[color(0)]];
};

struct main0_in
{
    float2 v_uv [[user(locn0)]];
};

fragment main0_out main0(main0_in in [[stage_in]], constant buffer_t& buffer, texture2d<float> u_mask [[texture(0)]], texture2d<float> u_contour [[texture(1)]], texture2d<float> u_albedo [[texture(2)]], sampler u_maskSmplr [[sampler(0)]], sampler u_contourSmplr [[sampler(1)]], sampler u_albedoSmplr [[sampler(2)]])
{
    main0_out out = {};
    float2 _22 = float2(in.v_uv.x, 1.0 - in.v_uv.y);
    float _32;
    if (buffer.u_hasBgMask == 1)
    {
        _32 = u_mask.sample(u_maskSmplr, _22).x;
    }
    else
    {
        _32 = 0.0;
    }
    float _t1 = _32;
    if (buffer.u_hasBgMask == 0)
    {
        discard_fragment();
    }
    float _63 = abs(buffer.u_feather);
    float2 _71 = float2(10.0) / buffer.u_ScreenParams.xy;
    float _188 = buffer.u_feather * 0.4799999892711639404296875;
    float _194 = (buffer.u_threshold - 0.5) * 0.800000011920928955078125;
    _t1 = smoothstep(fast::clamp((0.4900000095367431640625 - _188) + _194, 0.00999999977648258209228515625, 0.980000019073486328125), fast::clamp((0.5 + _188) + _194, 0.010999999940395355224609375, 0.9900000095367431640625), (((((((((0.0 + u_mask.sample(u_maskSmplr, (_22 + ((float2(-1.0) * _71) * _63))).x) + u_mask.sample(u_maskSmplr, (_22 + ((float2(0.0, -1.0) * _71) * _63))).x) + u_mask.sample(u_maskSmplr, (_22 + ((float2(1.0, -1.0) * _71) * _63))).x) + u_mask.sample(u_maskSmplr, (_22 + ((float2(-1.0, 0.0) * _71) * _63))).x) + u_mask.sample(u_maskSmplr, (_22 + ((float2(0.0) * _71) * _63))).x) + u_mask.sample(u_maskSmplr, (_22 + ((float2(1.0, 0.0) * _71) * _63))).x) + u_mask.sample(u_maskSmplr, (_22 + ((float2(-1.0, 1.0) * _71) * _63))).x) + u_mask.sample(u_maskSmplr, (_22 + ((float2(0.0, 1.0) * _71) * _63))).x) + u_mask.sample(u_maskSmplr, (_22 + ((float2(1.0) * _71) * _63))).x) / 9.0);
    float4 _214 = u_contour.sample(u_contourSmplr, in.v_uv);
    float _215 = _214.x;
    float4 _t6 = float4(1.0);
    if (buffer.u_outputType == 0)
    {
        if (buffer.u_maskAlpha == 1)
        {
            _t6 = float4(buffer.u_maskColor, 1.0) * _t1;
        }
        else
        {
            _t6 = float4(buffer.u_maskColor * _t1, 1.0);
        }
    }
    else
    {
        if (buffer.u_outputType == 1)
        {
            _t6 = u_albedo.sample(u_albedoSmplr, in.v_uv) * _t1;
        }
        else
        {
            if (buffer.u_outputType == 2)
            {
                if (buffer.u_maskAlpha == 1)
                {
                    _t6 = float4(buffer.u_maskColor, 1.0) * _215;
                }
                else
                {
                    _t6 = float4(buffer.u_maskColor * _215, 1.0);
                }
            }
        }
    }
    out.o_fragColor = _t6;
    return out;
}

