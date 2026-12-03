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

constant float4 _712 = {};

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
    float4 _324 = inputTexture.sample(inputTextureSmplr, in.uv0);
    float4 _647 = _712;
    _647.x = fma(_324.y, 0.0039215688593685626983642578125, _324.x);
    float4 _649 = _647;
    _649.y = fma(_324.w, 0.0039215688593685626983642578125, _324.z);
    float _385 = fast::max(1.0, fast::max(fast::max(buffer.ColorRadius.x, buffer.ColorRadius.y), buffer.ColorRadius.z) / buffer.MaxRadius);
    float4 _688;
    float4 _692;
    _692 = float4(1.0);
    _688 = _649;
    float4 _460;
    float4 _464;
    float _467;
    for (float _676 = 1.0, _677 = 1.0; _676 <= 1024.0; _692 = _464, _688 = _460, _677 = _467, _676 += 1.0)
    {
        if (_677 > 1024.0)
        {
            break;
        }
        bool _398 = _677 <= buffer.ColorRadius.x;
        bool _406;
        if (!_398)
        {
            _406 = _677 <= buffer.ColorRadius.y;
        }
        else
        {
            _406 = _398;
        }
        bool _414;
        if (!_406)
        {
            _414 = _677 <= buffer.ColorRadius.z;
        }
        else
        {
            _414 = _406;
        }
        if ((_677 > (buffer.MaxRadius * _385)) || (!_414))
        {
            break;
        }
        float _481 = -(_677 * _677);
        float4 _651 = _712;
        _651.x = step(_677, buffer.ColorRadius.x) * exp(_481 / buffer.ColorSigma.x);
        float4 _653 = _651;
        _653.y = step(_677, buffer.ColorRadius.y) * exp(_481 / buffer.ColorSigma.y);
        float2 _520 = float2(0.0, _677);
        float2 _522 = fma(float2(1.0) / buffer.u_ScreenParams.xy, _520, in.uv0);
        float2 _528 = fma(float2(-1.0) / buffer.u_ScreenParams.xy, _520, in.uv0);
        float _530 = _522.y;
        float _532 = _528.y;
        float2 _683;
        if (buffer.edgeMode == 0)
        {
            _683 = float2(step(0.0, _530) * step(_530, 1.0), step(0.0, _532) * step(_532, 1.0));
        }
        else
        {
            _683 = float2(1.0);
        }
        float4 _536 = inputTexture.sample(inputTextureSmplr, _522);
        float4 _546 = inputTexture.sample(inputTextureSmplr, _528);
        _460 = fma((float4(fma(_536.y, 0.0039215688593685626983642578125, _536.x), fma(_536.w, 0.0039215688593685626983642578125, _536.z), 0.0, 0.0) * _683.x) + (float4(fma(_546.y, 0.0039215688593685626983642578125, _546.x), fma(_546.w, 0.0039215688593685626983642578125, _546.z), 0.0, 0.0) * _683.y), _653, _688);
        _464 = _692 + (_653 * 2.0);
        _467 = _677 + _385;
    }
    float4 _474 = _688 / _692;
    float _621 = _474.x * 255.0;
    float _630 = _474.y * 255.0;
    out.gl_FragColor = float4(floor(_621) * 0.0039215688593685626983642578125, fract(_621), floor(_630) * 0.0039215688593685626983642578125, fract(_630));
    return out;
}

