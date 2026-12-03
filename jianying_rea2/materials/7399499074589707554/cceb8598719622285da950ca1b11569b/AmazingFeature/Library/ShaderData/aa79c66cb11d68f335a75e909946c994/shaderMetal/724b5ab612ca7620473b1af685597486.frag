#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

struct buffer_t
{
    float u_Delay;
    float2 u_ScreenParams;
    float angle;
    float blur_size;
    float intensity;
};

struct main0_out
{
    float4 gl_FragColor [[color(0)]];
};

struct main0_in
{
    float2 uv0 [[user(uv0)]];
};

fragment main0_out main0(main0_in in [[stage_in]], constant buffer_t& buffer, texture2d<float> inputTexture [[texture(0)]], sampler inputTextureSmplr [[sampler(0)]])
{
    main0_out out = {};
    float _201 = buffer.angle * 0.01745329238474369049072265625;
    float2 _206 = float2(cos(_201), sin(_201));
    float2 _225 = float2(buffer.blur_size / buffer.u_ScreenParams.x, buffer.blur_size / buffer.u_ScreenParams.y) * 1.25;
    float4 _228 = inputTexture.sample(inputTextureSmplr, in.uv0);
    int _282;
    float4 _283;
    float _284;
    float2 _285;
    float2 _286;
    float _287;
    _287 = 1.0;
    _286 = in.uv0;
    _285 = in.uv0;
    _284 = 1.0;
    _283 = float4(0.0);
    _282 = 1;
    for (; _282 < 9; )
    {
        float2 _242 = fma(_206, _225, _285);
        float2 _247 = fma(-_206, _225, _286);
        float _250 = _287 * buffer.u_Delay;
        _287 = _250;
        _286 = _247;
        _285 = _242;
        _284 = fma(_250, 2.0, _284);
        _283 = (_283 + (inputTexture.sample(inputTextureSmplr, _242) * _250)) + (inputTexture.sample(inputTextureSmplr, _247) * _250);
        _282++;
        continue;
    }
    out.gl_FragColor = ((_283 + (_228 * 1.0)) / float4(_284)) * buffer.intensity;
    return out;
}

