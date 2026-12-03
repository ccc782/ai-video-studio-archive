#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

struct buffer_t
{
    float2 u_offsetUV;
    float4 u_ScreenParams;
    float u_rotateUV;
    float2 u_scaleUV;
};

struct main0_out
{
    float4 o_fragColor [[color(0)]];
};

struct main0_in
{
    float2 v_uv [[user(locn0)]];
};

fragment main0_out main0(main0_in in [[stage_in]], constant buffer_t& buffer, texture2d<float> u_inputTexture [[texture(0)]], sampler u_inputTextureSmplr [[sampler(0)]])
{
    main0_out out = {};
    float2 _t0 = in.v_uv - buffer.u_offsetUV;
    _t0.y *= (buffer.u_ScreenParams.y / buffer.u_ScreenParams.x);
    float _38 = sin(buffer.u_rotateUV);
    float _41 = cos(buffer.u_rotateUV);
    _t0 = float2x2(float2(_41, _38), float2(-_38, _41)) * _t0;
    _t0.y *= (buffer.u_ScreenParams.x / buffer.u_ScreenParams.y);
    float2 _69 = _t0;
    float2 _73 = (_69 / buffer.u_scaleUV) + buffer.u_offsetUV;
    _t0 = _73;
    out.o_fragColor = u_inputTexture.sample(u_inputTextureSmplr, _73);
    return out;
}

