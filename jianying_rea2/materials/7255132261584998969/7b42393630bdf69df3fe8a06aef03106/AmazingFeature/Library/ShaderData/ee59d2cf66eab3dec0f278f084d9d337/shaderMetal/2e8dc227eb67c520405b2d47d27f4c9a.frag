#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

struct buffer_t
{
    float u_Steps;
    int GLOWSAMPLE;
    float u_Angle;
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

fragment main0_out main0(main0_in in [[stage_in]], constant buffer_t& buffer, texture2d<float> u_InputTex [[texture(0)]], sampler u_InputTexSmplr [[sampler(0)]])
{
    main0_out out = {};
    float _178 = buffer.u_Angle * 0.01745329238474369049072265625;
    float2 _241 = (float2(cos(_178), sin(_178)) / ((buffer.u_ScreenParams.xy * 720.0) / float2(fast::min(buffer.u_ScreenParams.x, buffer.u_ScreenParams.y)))) * buffer.u_Steps;
    float4 _244 = u_InputTex.sample(u_InputTexSmplr, in.uv0);
    float _253 = float(buffer.GLOWSAMPLE);
    float4 _358;
    float _359;
    _359 = 0.099734999239444732666015625;
    _358 = float4(0.0);
    float4 _305;
    float _309;
    for (int _357 = 1; _357 <= 1024; _359 = _309, _358 = _305, _357++)
    {
        if (_357 > buffer.GLOWSAMPLE)
        {
            break;
        }
        float _266 = float(_357);
        float _286 = _266 / _253;
        float _353 = exp(((_286 * (-7.5)) * (_286 * 15.0)) * 0.0625);
        float _356 = _353 * 0.099734999239444732666015625;
        _305 = (_358 + (pow(u_InputTex.sample(u_InputTexSmplr, (in.uv0 + (_241 * _266))), float4(2.2000000476837158203125)) * _356)) + (pow(u_InputTex.sample(u_InputTexSmplr, (in.uv0 + (_241 * float(-_357)))), float4(2.2000000476837158203125)) * _356);
        _309 = fma(_353, 0.19946999847888946533203125, _359);
    }
    out.gl_FragColor = fast::clamp(pow((_358 + (pow(_244, float4(2.2000000476837158203125)) * 0.099734999239444732666015625)) / float4(_359), float4(0.454545438289642333984375)), float4(0.0), float4(1.0));
    return out;
}

