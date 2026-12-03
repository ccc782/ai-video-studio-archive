#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

struct buffer_t
{
    float u_BlurScale;
    float blurRadius;
    float fit_scale;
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

fragment main0_out main0(main0_in in [[stage_in]], constant buffer_t& buffer, texture2d<float> u_X1InputTex [[texture(0)]], sampler u_X1InputTexSmplr [[sampler(0)]])
{
    main0_out out = {};
    float _180 = in.v_bloomPara.y * buffer.fit_scale;
    float2 _249 = ((float2(7.5497901264043321134522557258606e-08, 1.0) / ((float2(720.0) * buffer.u_ScreenParams.xy) / float2(fast::min(buffer.u_ScreenParams.x, buffer.u_ScreenParams.y)))) * buffer.u_BlurScale) * _180;
    float4 _252 = u_X1InputTex.sample(u_X1InputTexSmplr, in.uv0);
    float _260 = buffer.blurRadius * _180;
    float4 _359;
    _359 = float4(0.0);
    float4 _305;
    float _309;
    float4 _361;
    float _362;
    float _358 = 1.0;
    float _360 = 1.0099999904632568359375;
    for (;;)
    {
        if (_358 <= 25.0)
        {
            float _285 = _358 / _260;
            float _293 = fma(exp(((_285 * (-7.5)) * (_285 * 15.0)) * 0.0625) - 0.5, 1.019999980926513671875, 0.5);
            _305 = (_359 + (pow(u_X1InputTex.sample(u_X1InputTexSmplr, (in.uv0 + (_249 * _358))), float4(2.2000000476837158203125)) * _293)) + (pow(u_X1InputTex.sample(u_X1InputTexSmplr, (in.uv0 + (_249 * (-_358)))), float4(2.2000000476837158203125)) * _293);
            _309 = fma(_293, 2.0, _360);
            if (_358 > _260)
            {
                _362 = _309;
                _361 = _305;
                break;
            }
            _360 = _309;
            _359 = _305;
            _358 += 1.0;
            continue;
        }
        else
        {
            _362 = _360;
            _361 = _359;
            break;
        }
    }
    out.gl_FragColor = pow(fast::clamp((_361 + (pow(_252, float4(2.2000000476837158203125)) * 1.0099999904632568359375)) / float4(_362), float4(0.0), float4(1.0)), float4(0.4545454680919647216796875));
    return out;
}

