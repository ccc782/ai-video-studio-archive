#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

struct buffer_t
{
    float u_BlurScale;
    float blurRadius;
    float4 u_ScreenParams;
};

struct main0_out
{
    float4 gl_FragColor [[color(0)]];
};

struct main0_in
{
    float2 uv0 [[user(uv0)]];
    float4 v_bloomPara [[user(v_bloomPara)]];
};

fragment main0_out main0(main0_in in [[stage_in]], constant buffer_t& buffer, texture2d<float> screen_Texture [[texture(0)]], sampler screen_TextureSmplr [[sampler(0)]])
{
    main0_out out = {};
    float2 _245 = ((float2(1.0, 0.0) / ((float2(720.0) * buffer.u_ScreenParams.xy) / float2(fast::min(buffer.u_ScreenParams.x, buffer.u_ScreenParams.y)))) * buffer.u_BlurScale) * in.v_bloomPara.y;
    float4 _248 = screen_Texture.sample(screen_TextureSmplr, in.uv0);
    float _256 = buffer.blurRadius * in.v_bloomPara.y;
    float4 _355;
    _355 = float4(0.0);
    float4 _301;
    float _305;
    float4 _357;
    float _358;
    float _354 = 1.0;
    float _356 = 1.0099999904632568359375;
    for (;;)
    {
        if (_354 <= 25.0)
        {
            float _281 = _354 / _256;
            float _289 = fma(exp(((_281 * (-7.5)) * (_281 * 15.0)) * 0.0625) - 0.5, 1.019999980926513671875, 0.5);
            _301 = (_355 + (pow(screen_Texture.sample(screen_TextureSmplr, (in.uv0 + (_245 * _354))), float4(2.2000000476837158203125)) * _289)) + (pow(screen_Texture.sample(screen_TextureSmplr, (in.uv0 + (_245 * (-_354)))), float4(2.2000000476837158203125)) * _289);
            _305 = fma(_289, 2.0, _356);
            if (_354 > _256)
            {
                _358 = _305;
                _357 = _301;
                break;
            }
            _356 = _305;
            _355 = _301;
            _354 += 1.0;
            continue;
        }
        else
        {
            _358 = _356;
            _357 = _355;
            break;
        }
    }
    out.gl_FragColor = pow(fast::clamp((_357 + (pow(_248, float4(2.2000000476837158203125)) * 1.0099999904632568359375)) / float4(_358), float4(0.0), float4(1.0)), float4(0.4545454680919647216796875));
    return out;
}

