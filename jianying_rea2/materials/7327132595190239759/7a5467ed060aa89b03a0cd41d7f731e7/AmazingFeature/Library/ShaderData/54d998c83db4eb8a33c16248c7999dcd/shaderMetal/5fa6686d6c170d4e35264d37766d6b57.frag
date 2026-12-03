#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

struct buffer_t
{
    float4 u_ScreenParams;
    int u_MatteMode;
};

struct main0_out
{
    float4 gl_FragColor [[color(0)]];
};

struct main0_in
{
    float2 uv0 [[user(uv0)]];
};

fragment main0_out main0(main0_in in [[stage_in]], constant buffer_t& buffer, texture2d<float> u_InputTexture [[texture(0)]], texture2d<float> u_MaskTexture [[texture(1)]], sampler u_InputTextureSmplr [[sampler(0)]], sampler u_MaskTextureSmplr [[sampler(1)]])
{
    main0_out out = {};
    float4 _33 = u_InputTexture.sample(u_InputTextureSmplr, in.uv0);
    float2 _163;
    if (buffer.u_ScreenParams.y >= buffer.u_ScreenParams.x)
    {
        float2 _151 = in.uv0;
        _151.x = fma(in.uv0.x - 0.5, buffer.u_ScreenParams.x / buffer.u_ScreenParams.y, 0.5);
        _163 = _151;
    }
    else
    {
        float2 _160 = in.uv0;
        _160.y = fma(in.uv0.y - 0.5, buffer.u_ScreenParams.y / buffer.u_ScreenParams.x, 0.5);
        _163 = _160;
    }
    float4 _92 = u_MaskTexture.sample(u_MaskTextureSmplr, _163);
    float _96 = _92.w;
    float _164;
    if (buffer.u_MatteMode == 1)
    {
        _164 = dot(_92.xyz, float3(0.2989999949932098388671875, 0.58700001239776611328125, 0.114000000059604644775390625));
    }
    else
    {
        float _165;
        if (buffer.u_MatteMode == 2)
        {
            _165 = 1.0 - _96;
        }
        else
        {
            float _166;
            if (buffer.u_MatteMode == 3)
            {
                _166 = 1.0 - dot(_92.xyz, float3(0.2989999949932098388671875, 0.58700001239776611328125, 0.114000000059604644775390625));
            }
            else
            {
                _166 = _96;
            }
            _165 = _166;
        }
        _164 = _165;
    }
    out.gl_FragColor = _33 * _164;
    return out;
}

