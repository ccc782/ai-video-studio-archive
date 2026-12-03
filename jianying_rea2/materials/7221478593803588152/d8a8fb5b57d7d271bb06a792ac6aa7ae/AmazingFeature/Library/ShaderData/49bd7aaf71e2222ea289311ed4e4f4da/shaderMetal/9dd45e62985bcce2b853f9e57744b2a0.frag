#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

struct buffer_t
{
    float2 center;
    float2 u_ScreenParams;
    float rotate;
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
    float4 _304;
    _304 = float4(0.0);
    for (int _303 = 0; _303 < 15; )
    {
        float _172 = float(_303) * 0.066666670143604278564453125;
        float _207 = mix(0.0, buffer.rotate, _172) * 0.01745329238474369049072265625;
        float2 _210 = in.uv0 - buffer.center;
        float _215 = buffer.u_ScreenParams.x / buffer.u_ScreenParams.y;
        float2 _293 = _210;
        _293.x = _210.x * _215;
        float _221 = cos(_207);
        float _223 = sin(_207);
        float2 _233 = _293 * float2x2(float2(_221, -_223), float2(_223, _221));
        float2 _296 = _233;
        _296.x = _233.x / _215;
        float _252 = mix(0.0, -buffer.rotate, _172) * 0.01745329238474369049072265625;
        float _266 = cos(_252);
        float _268 = sin(_252);
        float2 _278 = _293 * float2x2(float2(_266, -_268), float2(_268, _266));
        float2 _302 = _278;
        _302.x = _278.x / _215;
        _304 = (_304 + inputTex.sample(inputTexSmplr, (_296 + buffer.center))) + inputTex.sample(inputTexSmplr, (_302 + buffer.center));
        _303++;
        continue;
    }
    out.gl_FragColor = _304 * float4(0.0333333350718021392822265625);
    return out;
}

