#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

struct buffer_t
{
    float progress;
};

struct main0_out
{
    float4 gl_FragColor [[color(0)]];
};

struct main0_in
{
    float2 texCoord [[user(texCoord)]];
};

fragment main0_out main0(main0_in in [[stage_in]], constant buffer_t& buffer, texture2d<float> inputImageTexture [[texture(0)]], texture2d<float> inputImageTexture2 [[texture(1)]], sampler inputImageTextureSmplr [[sampler(0)]], sampler inputImageTexture2Smplr [[sampler(1)]])
{
    main0_out out = {};
    float _414;
    if (buffer.progress < 0.5)
    {
        _414 = ((((16.0 * buffer.progress) * buffer.progress) * buffer.progress) * buffer.progress) * buffer.progress;
    }
    else
    {
        float _242 = buffer.progress - 1.0;
        _414 = fma((((16.0 * _242) * _242) * _242) * _242, _242, 1.0);
    }
    float2 _415;
    if (_414 < 0.499998986721038818359375)
    {
        _415 = float2(0.5) + ((in.texCoord - float2(0.5)) * (1.0 - _414));
    }
    else
    {
        _415 = float2(0.5) + ((in.texCoord - float2(0.5)) * (2.0 - _414));
    }
    float2 _288 = _415 - float2(0.5);
    float3 _417;
    _417 = float3(0.0);
    float3 _330;
    for (int _416 = -10; _416 <= 10; _417 = _330, _416++)
    {
        float2 _306 = abs(_415 + (((_288 * (0.013888888992369174957275390625 * float(_416))) * 2.0) * _414));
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
        _330 = _417 + inputImageTexture.sample(inputImageTextureSmplr, _427).xyz;
    }
    float _197 = 1.0 - _414;
    float3 _419;
    _419 = float3(0.0);
    float3 _389;
    for (int _418 = -10; _418 <= 10; _419 = _389, _418++)
    {
        float2 _365 = abs(_415 + (((_288 * (0.013888888992369174957275390625 * float(_418))) * 2.0) * _197));
        float _367 = _365.x;
        float2 _420;
        if (_367 > 1.0)
        {
            float2 _409 = _365;
            _409.x = 2.0 - _367;
            _420 = _409;
        }
        else
        {
            _420 = _365;
        }
        float2 _421;
        if (_420.y > 1.0)
        {
            float2 _413 = _420;
            _413.y = 2.0 - _420.y;
            _421 = _413;
        }
        else
        {
            _421 = _420;
        }
        _389 = _419 + inputImageTexture2.sample(inputImageTexture2Smplr, _421).xyz;
    }
    if (_414 <= 0.5)
    {
        out.gl_FragColor = float4(_417 * float3(0.0476190485060214996337890625), 1.0);
    }
    else
    {
        out.gl_FragColor = float4(_419 * float3(0.0476190485060214996337890625), 1.0);
    }
    return out;
}

