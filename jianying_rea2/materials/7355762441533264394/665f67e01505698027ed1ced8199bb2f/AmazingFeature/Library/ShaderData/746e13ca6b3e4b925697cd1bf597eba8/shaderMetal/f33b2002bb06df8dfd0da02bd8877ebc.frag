#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

struct buffer_t
{
    float4 u_ScreenParams;
    float u_sigma;
    float u_vertR;
};

struct main0_out
{
    float4 gl_FragColor [[color(0)]];
};

struct main0_in
{
    float2 uv0 [[user(locn0)]];
};

fragment main0_out main0(main0_in in [[stage_in]], constant buffer_t& buffer, texture2d<float> u_inputTexture [[texture(0)]], sampler u_inputTextureSmplr [[sampler(0)]])
{
    main0_out out = {};
    float4 _310;
    float _311;
    _311 = 10.0;
    _310 = u_inputTexture.sample(u_inputTextureSmplr, in.uv0) * 10.0;
    float4 _214;
    float _218;
    for (float _309 = 1.0; _309 <= 100.0; _311 = _218, _310 = _214, _309 += 1.0)
    {
        if (_309 > (buffer.u_vertR * 0.800000011920928955078125))
        {
            break;
        }
        float _244 = exp((-(_309 * _309)) / (((((2.0 * buffer.u_sigma) * buffer.u_sigma) * buffer.u_vertR) * buffer.u_vertR) * 0.00999999977648258209228515625));
        float2 _265 = (float2(buffer.u_ScreenParams.xy) / float2(fast::min(buffer.u_ScreenParams.x, buffer.u_ScreenParams.y))) * 800.0;
        float2 _272 = float2(0.0, _309);
        float2 _274 = fma(float2(1.0) / _265, _272, in.uv0);
        float2 _280 = fma(float2(-1.0) / _265, _272, in.uv0);
        float _285 = _274.y;
        float _296 = _280.y;
        _214 = _310 + ((((u_inputTexture.sample(u_inputTextureSmplr, _274) * step(_285, 1.0)) * step(0.0, _285)) + ((u_inputTexture.sample(u_inputTextureSmplr, _280) * step(_296, 1.0)) * step(0.0, _296))) * (_244 * 10.0));
        _218 = fma(_244, 20.0, _311);
    }
    out.gl_FragColor = _310 / float4(_311);
    return out;
}

