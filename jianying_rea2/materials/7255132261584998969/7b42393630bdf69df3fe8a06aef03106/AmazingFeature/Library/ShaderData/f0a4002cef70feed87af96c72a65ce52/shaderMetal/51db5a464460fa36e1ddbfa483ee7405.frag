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

constant float4 _691 = {};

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
    float4 _316 = inputTexture.sample(inputTextureSmplr, in.uv0);
    float4 _632 = _691;
    _632.x = fma(_316.y, 0.0039215688593685626983642578125, _316.x);
    float4 _634 = _632;
    _634.y = fma(_316.w, 0.0039215688593685626983642578125, _316.z);
    float _376 = fast::max(1.0, fast::max(fast::max(buffer.ColorRadius.x, buffer.ColorRadius.y), buffer.ColorRadius.z) / buffer.MaxRadius);
    float4 _672;
    float4 _676;
    _676 = float4(1.0);
    _672 = _634;
    float4 _447;
    float4 _451;
    for (float _661 = 1.0; _661 <= 1024.0; _676 = _451, _672 = _447, _661 += _376)
    {
        bool _385 = _661 <= buffer.ColorRadius.x;
        bool _393;
        if (!_385)
        {
            _393 = _661 <= buffer.ColorRadius.y;
        }
        else
        {
            _393 = _385;
        }
        bool _401;
        if (!_393)
        {
            _401 = _661 <= buffer.ColorRadius.z;
        }
        else
        {
            _401 = _393;
        }
        if ((_661 > (buffer.MaxRadius * _376)) || (!_401))
        {
            break;
        }
        float _466 = -(_661 * _661);
        float4 _636 = _691;
        _636.x = step(_661, buffer.ColorRadius.x) * exp(_466 / buffer.ColorSigma.x);
        float4 _638 = _636;
        _638.y = step(_661, buffer.ColorRadius.y) * exp(_466 / buffer.ColorSigma.y);
        float2 _505 = float2(0.0, _661);
        float2 _507 = fma(float2(1.0) / buffer.u_ScreenParams.xy, _505, in.uv0);
        float2 _513 = fma(float2(-1.0) / buffer.u_ScreenParams.xy, _505, in.uv0);
        float _515 = _507.y;
        float _517 = _513.y;
        float2 _667;
        if (buffer.edgeMode == 0)
        {
            _667 = float2(step(0.0, _515) * step(_515, 1.0), step(0.0, _517) * step(_517, 1.0));
        }
        else
        {
            _667 = float2(1.0);
        }
        float4 _521 = inputTexture.sample(inputTextureSmplr, _507);
        float4 _531 = inputTexture.sample(inputTextureSmplr, _513);
        _447 = fma((float4(fma(_521.y, 0.0039215688593685626983642578125, _521.x), fma(_521.w, 0.0039215688593685626983642578125, _521.z), 0.0, 0.0) * _667.x) + (float4(fma(_531.y, 0.0039215688593685626983642578125, _531.x), fma(_531.w, 0.0039215688593685626983642578125, _531.z), 0.0, 0.0) * _667.y), _638, _672);
        _451 = _676 + (_638 * 2.0);
    }
    float4 _459 = _672 / _676;
    float _606 = _459.x * 255.0;
    float _615 = _459.y * 255.0;
    out.gl_FragColor = float4(floor(_606) * 0.0039215688593685626983642578125, fract(_606), floor(_615) * 0.0039215688593685626983642578125, fract(_615));
    return out;
}

