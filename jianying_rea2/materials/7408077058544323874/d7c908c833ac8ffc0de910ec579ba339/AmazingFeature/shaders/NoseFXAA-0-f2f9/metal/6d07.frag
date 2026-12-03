#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

struct buffer_t
{
    float4 u_ScreenParams;
};

struct main0_out
{
    float4 gl_FragColor [[color(0)]];
};

struct main0_in
{
    float2 v_src_uv [[user(v_src_uv)]];
    float2 v_material_uv [[user(v_material_uv)]];
};

fragment main0_out main0(main0_in in [[stage_in]], constant buffer_t& buffer, texture2d<float> u_video [[texture(0)]], texture2d<float> u_mask [[texture(1)]], sampler u_videoSmplr [[sampler(0)]], sampler u_maskSmplr [[sampler(1)]])
{
    main0_out out = {};
    float FXAA_SPAN_MAX = 8.0;
    float FXAA_REDUCE_MUL = 0.125;
    float FXAA_REDUCE_MIN = 0.0078125;
    float2 pixels = float2(1.0) / buffer.u_ScreenParams.xy;
    float3 rgbNW = u_video.sample(u_videoSmplr, (in.v_src_uv + (float2(-1.0) * pixels))).xyz;
    float3 rgbNE = u_video.sample(u_videoSmplr, (in.v_src_uv + (float2(1.0, -1.0) * pixels))).xyz;
    float3 rgbSW = u_video.sample(u_videoSmplr, (in.v_src_uv + (float2(-1.0, 1.0) * pixels))).xyz;
    float3 rgbSE = u_video.sample(u_videoSmplr, (in.v_src_uv + (float2(1.0) * pixels))).xyz;
    float3 rgbM = u_video.sample(u_videoSmplr, in.v_src_uv).xyz;
    float3 luma = float3(0.2989999949932098388671875, 0.58700001239776611328125, 0.114000000059604644775390625);
    float lumaNW = dot(rgbNW, luma);
    float lumaNE = dot(rgbNE, luma);
    float lumaSW = dot(rgbSW, luma);
    float lumaSE = dot(rgbSE, luma);
    float lumaM = dot(rgbM, luma);
    float lumaMin = fast::min(lumaM, fast::min(fast::min(lumaNW, lumaNE), fast::min(lumaSW, lumaSE)));
    float lumaMax = fast::max(lumaM, fast::max(fast::max(lumaNW, lumaNE), fast::max(lumaSW, lumaSE)));
    float2 dir = float2(-((lumaNW + lumaNE) - (lumaSW + lumaSE)), (lumaNW + lumaSW) - (lumaNE + lumaSE));
    float dirReduce = fast::max((((lumaNW + lumaNE) + lumaSW) + lumaSE) * (0.25 * FXAA_REDUCE_MUL), FXAA_REDUCE_MIN);
    float rcpDirMin = 1.0 / (fast::min(abs(dir.x), abs(dir.y)) + dirReduce);
    dir = fast::min(float2(FXAA_SPAN_MAX, FXAA_SPAN_MAX), fast::max(float2(-FXAA_SPAN_MAX, -FXAA_SPAN_MAX), dir * rcpDirMin)) / buffer.u_ScreenParams.xy;
    float3 rgbA = (u_video.sample(u_videoSmplr, (in.v_src_uv + (dir * (-0.16666667163372039794921875)))).xyz + u_video.sample(u_videoSmplr, (in.v_src_uv + (dir * 0.16666667163372039794921875))).xyz) * 0.5;
    float3 rgbB = (rgbA * 0.5) + ((u_video.sample(u_videoSmplr, (in.v_src_uv + (dir * (-0.5)))).xyz + u_video.sample(u_videoSmplr, (in.v_src_uv + (dir * 0.5))).xyz) * 0.25);
    float lumaB = dot(rgbB, luma);
    float3 resColor;
    if ((lumaB < lumaMin) || (lumaMax < lumaB))
    {
        resColor = rgbA;
    }
    else
    {
        resColor = rgbB;
    }
    float3 srcColor = rgbM;
    float alpha = u_mask.sample(u_maskSmplr, in.v_material_uv).x;
    out.gl_FragColor = float4(mix(srcColor, resColor, float3(alpha)), 1.0);
    return out;
}

