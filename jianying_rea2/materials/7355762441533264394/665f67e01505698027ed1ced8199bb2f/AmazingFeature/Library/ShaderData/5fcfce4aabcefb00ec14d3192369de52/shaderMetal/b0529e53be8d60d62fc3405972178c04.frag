#pragma clang diagnostic ignored "-Wmissing-prototypes"

#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

// Implementation of the GLSL mod() function, which is slightly different than Metal fmod()
template<typename Tx, typename Ty>
inline Tx mod(Tx x, Ty y)
{
    return x - y * floor(x / y);
}

struct buffer_t
{
    float u_Steps;
    float u_Sample;
    float u_mirrorEdge;
    float u_Angle;
    float u_ExpandFlag;
    float4 u_ScreenParams;
};

struct main0_out
{
    float4 gl_FragColor [[color(0)]];
};

struct main0_in
{
    float2 uv0 [[user(locn0)]];
};

fragment main0_out main0(main0_in in [[stage_in]], constant buffer_t& buffer, texture2d<float> u_InputTexture [[texture(0)]], sampler u_InputTextureSmplr [[sampler(0)]])
{
    main0_out out = {};
    float _216 = buffer.u_Angle * 0.01745329238474369049072265625;
    float2 _287 = (float2(cos(_216), sin(_216)) / ((buffer.u_ScreenParams.xy * (fma(buffer.u_ExpandFlag, 0.4000000059604644775390625, 1.0) * 720.0)) / float2(fast::min(buffer.u_ScreenParams.x, buffer.u_ScreenParams.y)))) * buffer.u_Steps;
    float4 _290 = u_InputTexture.sample(u_InputTextureSmplr, in.uv0);
    float4 _446;
    float _447;
    _447 = 0.099734999239444732666015625;
    _446 = float4(0.0);
    float4 _373;
    float _377;
    for (int _445 = 1; _445 <= 1024; _447 = _377, _446 = _373, _445++)
    {
        float _305 = float(_445);
        if (_305 > buffer.u_Sample)
        {
            break;
        }
        float2 _315 = in.uv0 + (_287 * _305);
        float2 _322 = in.uv0 + (_287 * float(-_445));
        float _324 = step(buffer.u_mirrorEdge, 0.5);
        float _329 = 1.0 - _324;
        float _354 = _305 / buffer.u_Sample;
        float _441 = exp(((_354 * (-7.5)) * (_354 * 15.0)) * 0.0625);
        float _444 = _441 * 0.099734999239444732666015625;
        _373 = (_446 + (pow(u_InputTexture.sample(u_InputTextureSmplr, ((_315 * _324) + (abs(mod(_315 - float2(1.0), float2(2.0)) - float2(1.0)) * _329))), float4(1.0)) * _444)) + (pow(u_InputTexture.sample(u_InputTextureSmplr, ((_322 * _324) + (abs(mod(_322 - float2(1.0), float2(2.0)) - float2(1.0)) * _329))), float4(1.0)) * _444);
        _377 = fma(_441, 0.19946999847888946533203125, _447);
    }
    out.gl_FragColor = fast::clamp(pow((_446 + (pow(_290, float4(1.0)) * 0.099734999239444732666015625)) / float4(_447), float4(1.0)), float4(0.0), float4(1.0));
    return out;
}

