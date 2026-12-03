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
    float4 u_ScreenParams;
    float2 pos;
    float rot;
};

struct main0_out
{
    float4 gl_FragColor [[color(0)]];
};

struct main0_in
{
    float2 uv0 [[user(uv0)]];
};

fragment main0_out main0(main0_in in [[stage_in]], constant buffer_t& buffer, texture2d<float> inputTex [[texture(0)]], sampler inputTexSmplr [[sampler(0)]])
{
    main0_out out = {};
    float _126 = buffer.rot * 0.01745329238474369049072265625;
    float2 _129 = (in.uv0 + buffer.pos) - float2(0.5);
    float _134 = buffer.u_ScreenParams.x / buffer.u_ScreenParams.y;
    float2 _177 = _129;
    _177.x = _129.x * _134;
    float _140 = cos(_126);
    float _142 = sin(_126);
    float2 _152 = _177 * float2x2(float2(_140, -_142), float2(_142, _140));
    float2 _180 = _152;
    _180.x = _152.x / _134;
    out.gl_FragColor = inputTex.sample(inputTexSmplr, abs(mod(_180 + float2(-0.5), float2(2.0)) - float2(1.0)));
    return out;
}

