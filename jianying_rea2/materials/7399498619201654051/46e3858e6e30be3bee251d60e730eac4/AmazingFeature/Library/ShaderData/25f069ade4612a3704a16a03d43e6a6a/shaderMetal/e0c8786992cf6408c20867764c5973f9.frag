#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

struct buffer_t
{
    float iTime;
    float speed;
    float4 u_ScreenParams;
    float glitchAmplitude;
};

struct main0_out
{
    float4 gl_FragColor [[color(0)]];
};

struct main0_in
{
    float2 TexCoords [[user(TexCoords)]];
};

fragment main0_out main0(main0_in in [[stage_in]], constant buffer_t& buffer, texture2d<float> u_inputTexture [[texture(0)]], texture2d<float> u_inputSrcTexture [[texture(1)]], sampler u_inputTextureSmplr [[sampler(0)]], sampler u_inputSrcTextureSmplr [[sampler(1)]])
{
    main0_out out = {};
    float2 _187 = floor(in.TexCoords * 8.0);
    int _452;
    int _453;
    float _454;
    float2 _455;
    float _456;
    _456 = 0.0;
    _455 = float2((in.TexCoords.x * (buffer.u_ScreenParams.x / buffer.u_ScreenParams.y)) / buffer.u_ScreenParams.x, exp(in.TexCoords.y));
    _454 = 0.5;
    _453 = int2(_187 * 6.0).x;
    _452 = 0;
    float _288;
    float _290;
    float2 _293;
    int _295;
    for (; _452 < 48; _456 = _288, _455 = _293, _454 = _290, _453 = _295, _452++)
    {
        if (_452 >= _453)
        {
            break;
        }
        float2 _317 = floor(_455);
        float _355 = floor((buffer.iTime * buffer.speed) * 20.0);
        float2 _362 = float2(_355 * 1.29898011684417724609375, _355 * 7.82330036163330078125);
        float2 _334 = smoothstep(float2(0.0), float2(3.0), fract(_455));
        float _338 = _334.x;
        _288 = fma(_454, mix(mix(fract(sin(dot(_317, _362)) * 43758.546875), fract(sin(dot(_317 + float2(1.0, 0.0), _362)) * 43758.546875), _338), mix(fract(sin(dot(_317 + float2(0.0, 1.0), _362)) * 43758.546875), fract(sin(dot(_317 + float2(1.0), _362)) * 43758.546875), _338), _334.y), _456);
        _290 = _454 * 0.5;
        _293 = _455 * 4.0;
        _295 = _453 - 1;
    }
    float _220 = smoothstep(9.9999997473787516355514526367188e-06, 0.20000000298023223876953125, buffer.glitchAmplitude * pow(_456, 12.0));
    float _431 = floor((buffer.iTime * buffer.speed) * 20.0);
    out.gl_FragColor = float4((u_inputTexture.sample(u_inputTextureSmplr, float2(in.TexCoords.x - _220, in.TexCoords.y)).xyz * (1.0 - _220)) + float3(fract(sin(dot(_187, float2(_431 * 1.29898011684417724609375, _431 * 7.82330036163330078125))) * 43758.546875) * _220), 1.0);
    out.gl_FragColor.w = u_inputSrcTexture.sample(u_inputSrcTextureSmplr, in.TexCoords).w;
    return out;
}

