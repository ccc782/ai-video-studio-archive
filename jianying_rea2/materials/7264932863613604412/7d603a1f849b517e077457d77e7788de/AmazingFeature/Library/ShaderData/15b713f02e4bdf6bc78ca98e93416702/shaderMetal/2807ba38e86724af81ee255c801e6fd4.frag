#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

struct buffer_t
{
    float u_antiAlphaMulity;
    float4 u_ScreenParams;
    float2 u_fullBlendTexSize;
};

constant float4 _477 = {};

struct main0_out
{
    float4 gl_FragColor [[color(0)]];
};

struct main0_in
{
    float2 uv0 [[user(uv0)]];
};

fragment main0_out main0(main0_in in [[stage_in]], constant buffer_t& buffer, texture2d<float> u_mattingblendTexture [[texture(0)]], texture2d<float> u_sucaiblendTexture [[texture(1)]], texture2d<float> u_inputImageTexture_2 [[texture(2)]], texture2d<float> u_inputImageTexture_1 [[texture(3)]], sampler u_mattingblendTextureSmplr [[sampler(0)]], sampler u_sucaiblendTextureSmplr [[sampler(1)]], sampler u_inputImageTexture_2Smplr [[sampler(2)]], sampler u_inputImageTexture_1Smplr [[sampler(3)]])
{
    main0_out out = {};
    float _466;
    if ((buffer.u_ScreenParams.y / buffer.u_ScreenParams.x) >= (buffer.u_fullBlendTexSize.y / buffer.u_fullBlendTexSize.x))
    {
        _466 = buffer.u_ScreenParams.y / buffer.u_fullBlendTexSize.y;
    }
    else
    {
        _466 = buffer.u_ScreenParams.x / buffer.u_fullBlendTexSize.x;
    }
    float4 _255 = u_inputImageTexture_1.sample(u_inputImageTexture_1Smplr, in.uv0);
    float4 _473;
    do
    {
        float2 _416 = (fma(float2(in.uv0.x, 1.0 - in.uv0.y), buffer.u_ScreenParams.xy, -(buffer.u_ScreenParams.xy * 0.5)) / (buffer.u_fullBlendTexSize * _466)) + float2(0.5);
        float _318 = _416.x;
        bool _319 = _318 >= 0.0;
        bool _325;
        if (_319)
        {
            _325 = _318 <= 1.0;
        }
        else
        {
            _325 = _319;
        }
        bool _331;
        if (_325)
        {
            _331 = _416.y >= 0.0;
        }
        else
        {
            _331 = _325;
        }
        bool _337;
        if (_331)
        {
            _337 = _416.y <= 1.0;
        }
        else
        {
            _337 = _331;
        }
        if (!_337)
        {
            _473 = _255;
            break;
        }
        float4 _341 = u_mattingblendTexture.sample(u_mattingblendTextureSmplr, _416);
        float4 _344 = u_sucaiblendTexture.sample(u_sucaiblendTextureSmplr, _416);
        float4 _472;
        if (buffer.u_antiAlphaMulity > 0.00999999977648258209228515625)
        {
            float3 _358 = _344.xyz / float3(fast::max(_344.w, 0.001000000047497451305389404296875));
            float4 _445 = _344;
            _445.x = _358.x;
            float4 _447 = _445;
            _447.y = _358.y;
            float4 _449 = _447;
            _449.z = _358.z;
            _472 = _449;
        }
        else
        {
            _472 = _344;
        }
        float3 _377 = mix(_255.xyz, u_inputImageTexture_2.sample(u_inputImageTexture_2Smplr, in.uv0).xyz, float3(_341.x));
        float4 _452 = _477;
        _452.x = _377.x;
        float4 _454 = _452;
        _454.y = _377.y;
        float4 _456 = _454;
        _456.z = _377.z;
        _473 = float4(mix(_456.xyz, _472.xyz, float3(_472.w)), 1.0);
        break;
    } while(false);
    out.gl_FragColor = _473;
    return out;
}

