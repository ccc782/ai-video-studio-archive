#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

struct buffer_t
{
    float iTime;
    float grid_num;
    float4 u_ScreenParams;
    float maskSize;
};

struct main0_out
{
    float4 gl_FragColor [[color(0)]];
};

struct main0_in
{
    float2 uv0 [[user(uv0)]];
    float2 uv1 [[user(uv1)]];
};

fragment main0_out main0(main0_in in [[stage_in]], constant buffer_t& buffer, texture2d<float> inputImageTexture [[texture(0)]], sampler inputImageTextureSmplr [[sampler(0)]])
{
    main0_out out = {};
    float _248 = floor(buffer.iTime * 7.0);
    float2 _426;
    float2 _427;
    if (buffer.u_ScreenParams.x < buffer.u_ScreenParams.y)
    {
        float _260 = buffer.u_ScreenParams.x / buffer.grid_num;
        float _264 = buffer.u_ScreenParams.y / _260;
        float _279 = in.uv1.y - ((fma(-floor(_264), _260, buffer.u_ScreenParams.y) * 0.5) / buffer.u_ScreenParams.y);
        float _290 = (floor(in.uv1.x * buffer.grid_num) / buffer.grid_num) + (0.5 / buffer.grid_num);
        float _301 = (floor(_279 * _264) / _264) + (0.5 / _264);
        float2 _412 = float2(_290, _279);
        _412.y = _301;
        _427 = float2(fract(sin(_290 * _248) * 100000.0), fract(sin(_301 * _248) * 100000.0));
        _426 = _412;
    }
    else
    {
        float _318 = buffer.u_ScreenParams.y / buffer.grid_num;
        float _322 = buffer.u_ScreenParams.x / _318;
        float _348 = (floor((in.uv1.x - ((fma(-floor(_322), _318, buffer.u_ScreenParams.x) * 0.5) / buffer.u_ScreenParams.x)) * _322) / _322) + (0.5 / _322);
        float _359 = (floor(in.uv1.y * buffer.grid_num) / buffer.grid_num) + (0.5 / buffer.grid_num);
        _427 = float2(fract(sin(_348 * _248) * 100000.0), fract(sin(_359 * _248) * 100000.0));
        _426 = float2(_348, _359);
    }
    float _208 = 1.0 - buffer.maskSize;
    out.gl_FragColor = inputImageTexture.sample(inputImageTextureSmplr, (_426 - (_427 * 0.00999999977648258209228515625))) * (((smoothstep(0.0, buffer.maskSize, in.uv0.x) * smoothstep(1.0, _208, in.uv0.x)) * smoothstep(0.0, buffer.maskSize, in.uv0.y)) * smoothstep(1.0, _208, in.uv0.y));
    return out;
}

