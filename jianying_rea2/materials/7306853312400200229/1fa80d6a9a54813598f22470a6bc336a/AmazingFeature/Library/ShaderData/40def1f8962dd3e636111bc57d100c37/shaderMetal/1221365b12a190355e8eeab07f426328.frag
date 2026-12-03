#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

struct buffer_t
{
    int edgeMode;
    float4 u_ScreenParams;
    float3 ColorRadius;
    float MaxRadius;
    float3 ColorSigma;
};

constant float4 _589 = {};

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
    float _326 = fast::max(1.0, fast::max(fast::max(buffer.ColorRadius.x, buffer.ColorRadius.y), buffer.ColorRadius.z) / buffer.MaxRadius);
    float4 _565;
    float4 _569;
    _569 = float4(1.0);
    _565 = inputTexture.sample(inputTextureSmplr, in.uv0);
    float4 _401;
    float4 _405;
    float _408;
    for (float _553 = 1.0, _554 = 1.0; _553 <= 1024.0; _569 = _405, _565 = _401, _554 = _408, _553 += 1.0)
    {
        if (_554 > 1024.0)
        {
            break;
        }
        bool _339 = _554 <= buffer.ColorRadius.x;
        bool _347;
        if (!_339)
        {
            _347 = _554 <= buffer.ColorRadius.y;
        }
        else
        {
            _347 = _339;
        }
        bool _355;
        if (!_347)
        {
            _355 = _554 <= buffer.ColorRadius.z;
        }
        else
        {
            _355 = _347;
        }
        if ((_554 > (buffer.MaxRadius * _326)) || (!_355))
        {
            break;
        }
        float _422 = -(_554 * _554);
        float4 _536 = _589;
        _536.x = step(_554, buffer.ColorRadius.x) * exp(_422 / buffer.ColorSigma.x);
        float4 _538 = _536;
        _538.y = step(_554, buffer.ColorRadius.y) * exp(_422 / buffer.ColorSigma.y);
        float2 _459 = float2(_554, 0.0);
        float2 _461 = fma(float2(1.0) / buffer.u_ScreenParams.xy, _459, in.uv0);
        float2 _467 = fma(float2(-1.0) / buffer.u_ScreenParams.xy, _459, in.uv0);
        float _469 = _461.x;
        float _471 = _467.x;
        float2 _560;
        if (buffer.edgeMode == 0)
        {
            _560 = float2(step(0.0, _469) * step(_469, 1.0), step(0.0, _471) * step(_471, 1.0));
        }
        else
        {
            _560 = float2(1.0);
        }
        _401 = fma((inputTexture.sample(inputTextureSmplr, _461) * _560.x) + (inputTexture.sample(inputTextureSmplr, _467) * _560.y), _538, _565);
        _405 = _569 + (_538 * 2.0);
        _408 = _554 + _326;
    }
    float4 _415 = _565 / _569;
    float _514 = _415.x * 255.0;
    float _523 = _415.y * 255.0;
    out.gl_FragColor = float4(floor(_514) * 0.0039215688593685626983642578125, fract(_514), floor(_523) * 0.0039215688593685626983642578125, fract(_523));
    return out;
}

