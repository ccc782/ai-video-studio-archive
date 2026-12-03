#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

struct buffer_t
{
    int inputWidth;
    float progress;
};

struct main0_out
{
    float4 gl_FragColor [[color(0)]];
};

struct main0_in
{
    float2 uv0 [[user(uv0)]];
};

fragment main0_out main0(main0_in in [[stage_in]], constant buffer_t& buffer, texture2d<float> inputImageTexture [[texture(0)]], texture2d<float> inputImageTexture2 [[texture(1)]], sampler inputImageTextureSmplr [[sampler(0)]], sampler inputImageTexture2Smplr [[sampler(1)]])
{
    main0_out out = {};
    float _171 = 5.0 / float(buffer.inputWidth);
    float _414;
    if (buffer.progress < 0.5)
    {
        _414 = ((((16.0 * buffer.progress) * buffer.progress) * buffer.progress) * buffer.progress) * buffer.progress;
    }
    else
    {
        float _243 = buffer.progress - 1.0;
        _414 = fma((((16.0 * _243) * _243) * _243) * _243, _243, 1.0);
    }
    float2 _415;
    if (_414 < 0.499998986721038818359375)
    {
        _415 = float2(0.5) + ((in.uv0 - float2(0.5)) * (1.0 + _414));
    }
    else
    {
        _415 = float2(0.5) + ((in.uv0 - float2(0.5)) * _414);
    }
    if (_414 <= 0.5)
    {
        float2 _288 = _415 - float2(0.5);
        float3 _425;
        _425 = float3(0.0);
        float3 _330;
        for (int _424 = -10; _424 <= 10; _425 = _330, _424++)
        {
            float2 _306 = abs(_415 + (((_288 * (_171 * float(_424))) * 2.0) * _414));
            float _308 = _306.x;
            float2 _426;
            if (_308 > 1.0)
            {
                float2 _401 = _306;
                _401.x = 2.0 - _308;
                _426 = _401;
            }
            else
            {
                _426 = _306;
            }
            float2 _427;
            if (_426.y > 1.0)
            {
                float2 _405 = _426;
                _405.y = 2.0 - _426.y;
                _427 = _405;
            }
            else
            {
                _427 = _426;
            }
            _330 = _425 + inputImageTexture.sample(inputImageTextureSmplr, _427).xyz;
        }
        out.gl_FragColor = float4(_425 * float3(0.0476190485060214996337890625), 1.0);
    }
    else
    {
        float _210 = 1.0 - _414;
        float2 _347 = _415 - float2(0.5);
        float3 _417;
        _417 = float3(0.0);
        float3 _389;
        for (int _416 = -10; _416 <= 10; _417 = _389, _416++)
        {
            float2 _365 = abs(_415 + (((_347 * (_171 * float(_416))) * 2.0) * _210));
            float _367 = _365.x;
            float2 _418;
            if (_367 > 1.0)
            {
                float2 _409 = _365;
                _409.x = 2.0 - _367;
                _418 = _409;
            }
            else
            {
                _418 = _365;
            }
            float2 _419;
            if (_418.y > 1.0)
            {
                float2 _413 = _418;
                _413.y = 2.0 - _418.y;
                _419 = _413;
            }
            else
            {
                _419 = _418;
            }
            _389 = _417 + inputImageTexture2.sample(inputImageTexture2Smplr, _419).xyz;
        }
        out.gl_FragColor = float4(_417 * float3(0.0476190485060214996337890625), 1.0);
    }
    return out;
}

