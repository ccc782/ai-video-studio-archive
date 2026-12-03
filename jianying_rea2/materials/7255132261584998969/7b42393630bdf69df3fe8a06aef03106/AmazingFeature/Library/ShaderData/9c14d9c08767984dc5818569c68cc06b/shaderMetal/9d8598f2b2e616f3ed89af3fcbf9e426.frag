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

constant float4 _568 = {};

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
    float _317 = fast::max(1.0, fast::max(fast::max(buffer.ColorRadius.x, buffer.ColorRadius.y), buffer.ColorRadius.z) / buffer.MaxRadius);
    float4 _549;
    float4 _553;
    _553 = float4(1.0);
    _549 = inputTexture.sample(inputTextureSmplr, in.uv0);
    float4 _388;
    float4 _392;
    for (float _538 = 1.0; _538 <= 1024.0; _553 = _392, _549 = _388, _538 += _317)
    {
        bool _326 = _538 <= buffer.ColorRadius.x;
        bool _334;
        if (!_326)
        {
            _334 = _538 <= buffer.ColorRadius.y;
        }
        else
        {
            _334 = _326;
        }
        bool _342;
        if (!_334)
        {
            _342 = _538 <= buffer.ColorRadius.z;
        }
        else
        {
            _342 = _334;
        }
        if ((_538 > (buffer.MaxRadius * _317)) || (!_342))
        {
            break;
        }
        float _407 = -(_538 * _538);
        float4 _521 = _568;
        _521.x = step(_538, buffer.ColorRadius.x) * exp(_407 / buffer.ColorSigma.x);
        float4 _523 = _521;
        _523.y = step(_538, buffer.ColorRadius.y) * exp(_407 / buffer.ColorSigma.y);
        float2 _444 = float2(_538, 0.0);
        float2 _446 = fma(float2(1.0) / buffer.u_ScreenParams.xy, _444, in.uv0);
        float2 _452 = fma(float2(-1.0) / buffer.u_ScreenParams.xy, _444, in.uv0);
        float _454 = _446.x;
        float _456 = _452.x;
        float2 _544;
        if (buffer.edgeMode == 0)
        {
            _544 = float2(step(0.0, _454) * step(_454, 1.0), step(0.0, _456) * step(_456, 1.0));
        }
        else
        {
            _544 = float2(1.0);
        }
        _388 = fma((inputTexture.sample(inputTextureSmplr, _446) * _544.x) + (inputTexture.sample(inputTextureSmplr, _452) * _544.y), _523, _549);
        _392 = _553 + (_523 * 2.0);
    }
    float4 _400 = _549 / _553;
    float _499 = _400.x * 255.0;
    float _508 = _400.y * 255.0;
    out.gl_FragColor = float4(floor(_499) * 0.0039215688593685626983642578125, fract(_499), floor(_508) * 0.0039215688593685626983642578125, fract(_508));
    return out;
}

