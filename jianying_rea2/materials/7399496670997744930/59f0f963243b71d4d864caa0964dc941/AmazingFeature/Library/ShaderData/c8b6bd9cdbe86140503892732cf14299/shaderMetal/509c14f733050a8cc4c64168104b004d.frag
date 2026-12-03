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
    float2 u_flowParams;
    float show;
};

constant float4 _550 = {};

struct main0_out
{
    float4 gl_FragColor [[color(0)]];
};

struct main0_in
{
    float2 uv0 [[user(uv0)]];
};

fragment main0_out main0(main0_in in [[stage_in]], constant buffer_t& buffer, texture2d<float> opticalFlow [[texture(0)]], texture2d<float> u_InputTexture [[texture(1)]], sampler opticalFlowSmplr [[sampler(0)]], sampler u_InputTextureSmplr [[sampler(1)]])
{
    main0_out out = {};
    float2 _221 = float2(0.100000001490116119384765625 / buffer.u_flowParams.x, 0.100000001490116119384765625 / buffer.u_flowParams.y);
    float4 _234 = opticalFlow.sample(opticalFlowSmplr, float2(in.uv0.x, 1.0 - in.uv0.y));
    float4 _507 = _234;
    _507.y = -_234.y;
    float2 _242 = _507.xy * _221;
    float4 _509 = _550;
    _509.x = _242.x;
    float4 _511 = _509;
    _511.y = _242.y;
    float2 _348 = _511.xy * buffer.u_Steps;
    float4 _351 = u_InputTexture.sample(u_InputTextureSmplr, in.uv0);
    float4 _523;
    float _524;
    _524 = 0.099734999239444732666015625;
    _523 = float4(0.0);
    float4 _433;
    float _437;
    for (int _522 = 1; _522 <= 200; _524 = _437, _523 = _433, _522++)
    {
        float _365 = float(_522);
        if (_365 > buffer.u_Sample)
        {
            break;
        }
        float2 _375 = in.uv0 + (_348 * _365);
        float2 _382 = in.uv0 + (_348 * float(-_522));
        float _384 = step(buffer.u_mirrorEdge, 0.5);
        float _389 = 1.0 - _384;
        float _414 = _365 / buffer.u_Sample;
        float _501 = exp(((_414 * (-7.5)) * (_414 * 15.0)) * 0.0625);
        float _504 = _501 * 0.099734999239444732666015625;
        _433 = (_523 + (pow(u_InputTexture.sample(u_InputTextureSmplr, ((_375 * _384) + (abs(mod(_375 - float2(1.0), float2(2.0)) - float2(1.0)) * _389))), float4(1.0)) * _504)) + (pow(u_InputTexture.sample(u_InputTextureSmplr, ((_382 * _384) + (abs(mod(_382 - float2(1.0), float2(2.0)) - float2(1.0)) * _389))), float4(1.0)) * _504);
        _437 = fma(_501, 0.19946999847888946533203125, _524);
    }
    float2 _295 = _511.xy / _221;
    out.gl_FragColor = fast::clamp(pow((_523 + (pow(_351, float4(1.0)) * 0.099734999239444732666015625)) / float4(_524), float4(1.0)), float4(0.0), float4(1.0)) + (float4(fast::max(_295.x, 0.0), fast::max(_295.y, 0.0), 0.0, 1.0) * buffer.show);
    return out;
}

