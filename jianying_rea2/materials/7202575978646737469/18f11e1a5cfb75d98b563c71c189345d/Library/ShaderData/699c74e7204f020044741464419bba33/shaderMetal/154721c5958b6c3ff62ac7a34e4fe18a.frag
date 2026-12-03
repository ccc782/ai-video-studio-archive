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

fragment main0_out main0(main0_in in [[stage_in]], constant buffer_t& buffer, texture2d<float> u_X2InputTex [[texture(0)]], sampler u_X2InputTexSmplr [[sampler(0)]])
{
    main0_out out = {};
    float2 _246 = ((float2(7.5497901264043321134522557258606e-08, 1.0) / ((float2(720.0) * buffer.u_ScreenParams.xy) / float2(fast::min(buffer.u_ScreenParams.x, buffer.u_ScreenParams.y)))) * buffer.u_BlurScale) * in.v_bloomPara.y;
    float4 _249 = u_X2InputTex.sample(u_X2InputTexSmplr, in.uv0);
    float _257 = buffer.blurRadius * in.v_bloomPara.y;
    float4 _356;
    _356 = float4(0.0);
    float4 _302;
    float _306;
    float4 _358;
    float _359;
    float _355 = 1.0;
    float _357 = 1.0099999904632568359375;
    for (;;)
    {
        if (_355 <= 25.0)
        {
            float _282 = _355 / _257;
            float _290 = fma(exp(((_282 * (-7.5)) * (_282 * 15.0)) * 0.0625) - 0.5, 1.019999980926513671875, 0.5);
            _302 = (_356 + (pow(u_X2InputTex.sample(u_X2InputTexSmplr, (in.uv0 + (_246 * _355))), float4(2.2000000476837158203125)) * _290)) + (pow(u_X2InputTex.sample(u_X2InputTexSmplr, (in.uv0 + (_246 * (-_355)))), float4(2.2000000476837158203125)) * _290);
            _306 = fma(_290, 2.0, _357);
            if (_355 > _257)
            {
                _359 = _306;
                _358 = _302;
                break;
            }
            _357 = _306;
            _356 = _302;
            _355 += 1.0;
            continue;
        }
        else
        {
            _359 = _357;
            _358 = _356;
            break;
        }
    }
    out.gl_FragColor = pow(fast::clamp((_358 + (pow(_249, float4(2.2000000476837158203125)) * 1.0099999904632568359375)) / float4(_359), float4(0.0), float4(1.0)), float4(0.4545454680919647216796875));
    return out;
}

