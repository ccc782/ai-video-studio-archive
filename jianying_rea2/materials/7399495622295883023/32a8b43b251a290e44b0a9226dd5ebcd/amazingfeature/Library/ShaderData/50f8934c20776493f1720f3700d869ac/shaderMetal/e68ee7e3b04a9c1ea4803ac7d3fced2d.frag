#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

struct buffer_t
{
    float baseTexWidth;
    float baseTexHeight;
    float2 touchPoint;
    float stdDev;
    float blurSize;
    float radius;
    float scale;
};

struct main0_out
{
    float4 gl_FragColor [[color(0)]];
};

struct main0_in
{
    float2 uv0 [[user(uv0)]];
};

fragment main0_out main0(main0_in in [[stage_in]], constant buffer_t& buffer, texture2d<float> inputImageTextureSmall [[texture(0)]], texture2d<float> inputImageTexture [[texture(1)]], sampler inputImageTextureSmallSmplr [[sampler(0)]], sampler inputImageTextureSmplr [[sampler(1)]])
{
    main0_out out = {};
    float _57 = float(buffer.baseTexWidth);
    float _60 = float(buffer.baseTexHeight);
    float2 _70 = (float2(_57, _60) / float2(fast::min(_60, _57))) * 720.0;
    float2 _78 = _70 / float2(_70.x);
    float _91 = distance(in.uv0 * _78, buffer.touchPoint * _78) + 0.001000000047497451305389404296875;
    float _102 = fma(smoothstep(0.20000000298023223876953125, 1.38600003719329833984375, _91), buffer.stdDev, 0.00999999977648258209228515625);
    float2 _115 = (float2(1.0) / _70) * buffer.blurSize;
    float3 _577;
    float _579;
    _579 = 0.0;
    _577 = float3(0.0);
    float3 _582;
    float _583;
    for (float _574 = 1.0; _574 <= 5.0; _579 = _583, _577 = _582, _574 += 1.0)
    {
        _583 = _579;
        _582 = _577;
        float3 _586;
        float _587;
        for (float _580 = 1.0; _580 <= 5.0; _583 = _587, _582 = _586, _580 += 1.0)
        {
            float2 _137 = float2(_574, _580);
            float _138 = length(_137);
            if (_138 <= buffer.radius)
            {
                float _149 = _138 / buffer.scale;
                float _446 = 10.0 * exp(((-_149) * _149) / (_102 + 0.001000000047497451305389404296875));
                float3 _171 = inputImageTextureSmall.sample(inputImageTextureSmallSmplr, fma(_137, _115, in.uv0)).xyz;
                float _458 = pow(dot(_171, float3(0.300000011920928955078125, 0.589999973773956298828125, 0.10999999940395355224609375)) + 0.0030000000260770320892333984375, 0.300000011920928955078125) * 10.0;
                float _189 = -_580;
                float3 _197 = inputImageTextureSmall.sample(inputImageTextureSmallSmplr, fma(float2(_574, _189), _115, in.uv0)).xyz;
                float _469 = pow(dot(_197, float3(0.300000011920928955078125, 0.589999973773956298828125, 0.10999999940395355224609375)) + 0.0030000000260770320892333984375, 0.300000011920928955078125) * 10.0;
                float _213 = -_574;
                float3 _222 = inputImageTextureSmall.sample(inputImageTextureSmallSmplr, fma(float2(_213, _580), _115, in.uv0)).xyz;
                float _480 = pow(dot(_222, float3(0.300000011920928955078125, 0.589999973773956298828125, 0.10999999940395355224609375)) + 0.0030000000260770320892333984375, 0.300000011920928955078125) * 10.0;
                float3 _248 = inputImageTextureSmall.sample(inputImageTextureSmallSmplr, fma(float2(_213, _189), _115, in.uv0)).xyz;
                float _491 = pow(dot(_248, float3(0.300000011920928955078125, 0.589999973773956298828125, 0.10999999940395355224609375)) + 0.0030000000260770320892333984375, 0.300000011920928955078125) * 10.0;
                _587 = fma(_491, _446, fma(_480, _446, fma(_469, _446, fma(_458, _446, _583))));
                _586 = (((_582 + (_171 * (_458 * _446))) + (_197 * (_469 * _446))) + (_222 * (_480 * _446))) + (_248 * (_491 * _446));
            }
            else
            {
                _587 = _583;
                _586 = _582;
            }
        }
    }
    float3 _576;
    float _578;
    _578 = _579;
    _576 = _577;
    for (float _575 = 1.0; _575 <= 5.0; )
    {
        float _279 = _575 / buffer.scale;
        float _503 = 10.0 * exp(((-_279) * _279) / (_102 + 0.001000000047497451305389404296875));
        float3 _295 = inputImageTextureSmall.sample(inputImageTextureSmallSmplr, fma(float2(_575, 0.0), _115, in.uv0)).xyz;
        float _515 = pow(dot(_295, float3(0.300000011920928955078125, 0.589999973773956298828125, 0.10999999940395355224609375)) + 0.0030000000260770320892333984375, 0.300000011920928955078125) * 10.0;
        float _312 = -_575;
        float3 _320 = inputImageTextureSmall.sample(inputImageTextureSmallSmplr, fma(float2(_312, 0.0), _115, in.uv0)).xyz;
        float _526 = pow(dot(_320, float3(0.300000011920928955078125, 0.589999973773956298828125, 0.10999999940395355224609375)) + 0.0030000000260770320892333984375, 0.300000011920928955078125) * 10.0;
        float3 _343 = inputImageTextureSmall.sample(inputImageTextureSmallSmplr, fma(float2(0.0, _575), _115, in.uv0)).xyz;
        float _537 = pow(dot(_343, float3(0.300000011920928955078125, 0.589999973773956298828125, 0.10999999940395355224609375)) + 0.0030000000260770320892333984375, 0.300000011920928955078125) * 10.0;
        float3 _367 = inputImageTextureSmall.sample(inputImageTextureSmallSmplr, fma(float2(0.0, _312), _115, in.uv0)).xyz;
        float _548 = pow(dot(_367, float3(0.300000011920928955078125, 0.589999973773956298828125, 0.10999999940395355224609375)) + 0.0030000000260770320892333984375, 0.300000011920928955078125) * 10.0;
        _578 = fma(_548, _503, fma(_537, _503, fma(_526, _503, fma(_515, _503, _578))));
        _576 = (((_576 + (_295 * (_515 * _503))) + (_320 * (_526 * _503))) + (_343 * (_537 * _503))) + (_367 * (_548 * _503));
        _575 += 1.0;
        continue;
    }
    float3 _387 = inputImageTextureSmall.sample(inputImageTextureSmallSmplr, in.uv0).xyz;
    float _571 = pow(dot(_387, float3(0.300000011920928955078125, 0.589999973773956298828125, 0.10999999940395355224609375)) + 0.0030000000260770320892333984375, 0.300000011920928955078125);
    float4 _412 = inputImageTexture.sample(inputImageTextureSmplr, in.uv0);
    out.gl_FragColor = float4(mix(_412.xyz, (_576 + (_387 * (_571 * 100.0))) / float3(fma(_571, 100.0, _578)), float3(smoothstep(0.20000000298023223876953125, 0.300000011920928955078125, _91))), _412.w);
    return out;
}

