#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

struct buffer_t
{
    float2 u_ScreenParams;
    float blurSize;
    float angle;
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
    float _241 = buffer.angle * 0.01745329238474369049072265625;
    float2 _256 = float2(cos(_241), (sin(_241) * buffer.u_ScreenParams.x) / buffer.u_ScreenParams.y) * (buffer.blurSize * 0.100000001490116119384765625);
    float4 _260 = inputTexture.sample(inputTextureSmplr, in.uv0);
    float4 _371;
    float _372;
    _372 = 1.0099999904632568359375;
    _371 = float4(0.0);
    for (int _370 = 1; _370 <= 25; )
    {
        float _275 = float(_370);
        float _303 = fma(exp(((_275 * (-0.2999999821186065673828125)) * (_275 * 0.599999964237213134765625)) * 0.0625) - 0.5, 1.019999980926513671875, 0.5);
        _372 = fma(_303, 2.0, _372);
        _371 = (_371 + (pow(inputTexture.sample(inputTextureSmplr, (in.uv0 + (_256 * _275))), float4(1.0)) * _303)) + (pow(inputTexture.sample(inputTextureSmplr, (in.uv0 + (_256 * float(-_370)))), float4(1.0)) * _303);
        _370++;
        continue;
    }
    out.gl_FragColor = pow(fast::clamp((_371 + (pow(_260, float4(1.0)) * 1.0099999904632568359375)) / float4(_372), float4(0.0), float4(1.0)), float4(1.0));
    return out;
}

