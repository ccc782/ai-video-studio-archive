#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

struct buffer_t
{
    int hasBgTex;
    float4 u_ScreenParams;
    float2 bgTextureSize;
    float sourceOpacity;
    float bgBrightness;
    float3 GlowColor;
    float brightness;
    float glowUnderSource;
    float lightBackground;
    int combine;
};

constant float4 _536 = {};

struct main0_out
{
    float4 gl_FragColor [[color(0)]];
};

struct main0_in
{
    float2 uv0 [[user(uv0)]];
};

fragment main0_out main0(main0_in in [[stage_in]], constant buffer_t& buffer, texture2d<float> inputTexture [[texture(0)]], texture2d<float> bgTexture [[texture(1)]], texture2d<float> blurTexture1 [[texture(2)]], texture2d<float> blurTexture2 [[texture(3)]], sampler inputTextureSmplr [[sampler(0)]], sampler bgTextureSmplr [[sampler(1)]], sampler blurTexture1Smplr [[sampler(2)]], sampler blurTexture2Smplr [[sampler(3)]])
{
    main0_out out = {};
    float4 _73 = inputTexture.sample(inputTextureSmplr, in.uv0);
    float _75 = _73.w;
    float3 _82 = _73.xyz / float3(_75 + 9.9999997473787516355514526367188e-05);
    float4 _452 = _536;
    _452.x = _82.x;
    float4 _454 = _452;
    _454.y = _82.y;
    float4 _456 = _454;
    _456.z = _82.z;
    float4 _518;
    if (buffer.hasBgTex > 0)
    {
        float2 _460 = in.uv0;
        _460.y = 1.0 - in.uv0.y;
        float2 _111 = _460 - float2(0.5);
        float2 _137 = float2(_111.x * (buffer.u_ScreenParams.x / buffer.bgTextureSize.x), _111.y * (buffer.u_ScreenParams.y / buffer.bgTextureSize.y)) + float2(0.5);
        float _398 = _137.x;
        float _405 = _137.y;
        _518 = bgTexture.sample(bgTextureSmplr, _137) * (((step(0.0, _398) * step(_398, 1.0)) * step(0.0, _405)) * step(_405, 1.0));
    }
    else
    {
        _518 = float4(0.0, 0.0, 0.0, _75);
    }
    float4 _150 = float4(buffer.sourceOpacity);
    float4 _160 = blurTexture1.sample(blurTexture1Smplr, in.uv0);
    float4 _166 = blurTexture2.sample(blurTexture2Smplr, in.uv0);
    float _446 = fma(_166.w, 0.0039215688593685626983642578125, _166.z);
    float3 _180 = float4(fma(_160.y, 0.0039215688593685626983642578125, _160.x), fma(_160.w, 0.0039215688593685626983642578125, _160.z), fma(_166.y, 0.0039215688593685626983642578125, _166.x), _446).xyz / float3(_446 + 9.9999997473787516355514526367188e-05);
    float4 _481 = _536;
    _481.x = _180.x;
    float4 _483 = _481;
    _483.y = _180.y;
    float4 _485 = _483;
    _485.z = _180.z;
    float3 _192 = _485.xyz * buffer.GlowColor;
    float4 _487 = _536;
    _487.x = _192.x;
    float4 _489 = _487;
    _489.y = _192.y;
    float4 _491 = _489;
    _491.z = _192.z;
    float3 _203 = _491.xyz * buffer.brightness;
    float4 _493 = _536;
    _493.x = _203.x;
    float4 _495 = _493;
    _495.y = _203.y;
    float4 _497 = _495;
    _497.z = _203.z;
    float4 _230 = fast::clamp(mix(_518, _456, _150) * buffer.bgBrightness, float4(0.0), float4(1.0));
    float4 _234 = fast::clamp(mix(_497, mix(_497, _456, _150), float4(buffer.glowUnderSource)) * (1.0 - buffer.lightBackground), float4(0.0), float4(1.0));
    if (buffer.combine == 1)
    {
        out.gl_FragColor = float4(_234.xyz + _230.xyz, 1.0) * _75;
    }
    else
    {
        if (buffer.combine == 2)
        {
            out.gl_FragColor = float4(_230.xyz * _234.xyz, 1.0) * _75;
        }
        else
        {
            if (buffer.combine == 3)
            {
                out.gl_FragColor = float4(abs(_234.xyz - _230.xyz), 1.0) * _75;
            }
            else
            {
                if (buffer.combine == 4)
                {
                    float _299 = _230.x;
                    float _519;
                    if (_299 < 0.5)
                    {
                        _519 = (2.0 * _299) * _234.x;
                    }
                    else
                    {
                        _519 = fma((1.0 - _299) * (-2.0), 1.0 - _234.x, 1.0);
                    }
                    float _323 = _230.y;
                    float _521;
                    if (_323 < 0.5)
                    {
                        _521 = (2.0 * _323) * _234.y;
                    }
                    else
                    {
                        _521 = fma((1.0 - _323) * (-2.0), 1.0 - _234.y, 1.0);
                    }
                    float _346 = _230.z;
                    float _523;
                    if (_346 < 0.5)
                    {
                        _523 = (2.0 * _346) * _234.z;
                    }
                    else
                    {
                        _523 = fma((1.0 - _346) * (-2.0), 1.0 - _234.z, 1.0);
                    }
                    out.gl_FragColor = float4(_519, _521, _523, 1.0) * _75;
                }
                else
                {
                    out.gl_FragColor = float4(fma(_230.xyz - float3(1.0), float3(1.0) - _234.xyz, float3(1.0)), 1.0) * _75;
                }
            }
        }
    }
    return out;
}

