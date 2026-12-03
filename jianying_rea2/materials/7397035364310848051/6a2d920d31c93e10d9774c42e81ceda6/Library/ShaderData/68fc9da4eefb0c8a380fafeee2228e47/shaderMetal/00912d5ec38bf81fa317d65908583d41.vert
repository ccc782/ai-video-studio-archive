#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

struct buffer_t
{
    float4 u_ScreenParams;
    float4x4 u_InvModel;
};

struct main0_out
{
    float2 uv0 [[user(uv0)]];
    float4 v_color [[user(v_color)]];
    float4 v_bloomPara [[user(v_bloomPara)]];
    float4 v_bloomPara2 [[user(v_bloomPara2)]];
    float2 v_local_uv [[user(v_local_uv)]];
    float2 v_screen_uv [[user(v_screen_uv)]];
    float2 m [[user(m)]];
    float2 n [[user(n)]];
    float4 gl_Position [[position]];
};

struct main0_in
{
    float2 a_position [[attribute(0)]];
    float2 a_texcoord0 [[attribute(1)]];
    float4 a_color [[attribute(2)]];
    float4 a_bloomPara [[attribute(3)]];
    float4 a_bloomPara2 [[attribute(4)]];
};

vertex main0_out main0(main0_in in [[stage_in]], constant buffer_t& buffer)
{
    main0_out out = {};
    out.v_color = in.a_color;
    out.v_bloomPara = in.a_bloomPara;
    out.v_bloomPara2 = in.a_bloomPara2;
    float2 _28 = (in.a_texcoord0 * 2.0) - float2(1.0);
    out.gl_Position = sign(float4(_28, 0.0, 1.0));
    out.uv0 = in.a_texcoord0;
    out.v_local_uv = _28;
    out.gl_Position = float4(out.v_local_uv, 0.0, 1.0);
    out.v_local_uv.x *= (buffer.u_ScreenParams.x / buffer.u_ScreenParams.y);
    out.v_local_uv = (buffer.u_InvModel * float4(out.v_local_uv, 0.0, 1.0)).xy;
    float2 _112 = float2(in.a_position.x, fma(1.0 - fma(in.a_position.y, 0.5, 0.5), 2.0, -1.0));
    out.m = _112;
    out.n = _112 * _28;
    out.v_screen_uv = in.a_texcoord0;
    out.gl_Position.z = (out.gl_Position.z + out.gl_Position.w) * 0.5;       // Adjust clip-space for Metal
    return out;
}

