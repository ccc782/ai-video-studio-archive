#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

struct buffer_t
{
    float4 u_ScreenParams;
    float u_Amount;
    float2 u_Center;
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
    float _135 = buffer.u_Amount * 0.0444375015795230865478515625;
    float4 _238;
    float _239;
    _239 = 0.0;
    _238 = float4(0.0);
    for (float _237 = 0.0; _237 < 40.0; )
    {
        float _192 = fma(buffer.u_Amount, -0.888750016689300537109375, mix(0.0, 40.0, _237 * 0.02500000037252902984619140625) * _135) * 0.01745329238474369049072265625;
        float _194 = sin(_192);
        float _196 = cos(_192);
        float2 _199 = in.uv0 - buffer.u_Center;
        float _204 = buffer.u_ScreenParams.x / buffer.u_ScreenParams.y;
        float2 _233 = _199;
        _233.x = _199.x * _204;
        float2 _218 = float2x2(float2(_196, _194), float2(-_194, _196)) * _233;
        float2 _236 = _218;
        _236.x = _218.x / _204;
        _239 += 1.0;
        _238 += (inputTex.sample(inputTexSmplr, (_236 + buffer.u_Center)) * 1.0);
        _237 += 1.0;
        continue;
    }
    out.gl_FragColor = _238 / float4(_239);
    return out;
}

