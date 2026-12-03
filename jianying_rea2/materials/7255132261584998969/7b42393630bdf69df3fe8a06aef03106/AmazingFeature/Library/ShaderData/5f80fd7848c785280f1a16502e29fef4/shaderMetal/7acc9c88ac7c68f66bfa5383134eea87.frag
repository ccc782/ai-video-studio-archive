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

constant float _479 = {};
constant float4 _481 = {};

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
    float _76 = _73.w;
    float4 _464;
    if (buffer.hasBgTex > 0)
    {
        float2 _413 = in.uv0;
        _413.y = 1.0 - in.uv0.y;
        float2 _96 = _413 - float2(0.5);
        float2 _122 = float2(_96.x * (buffer.u_ScreenParams.x / buffer.bgTextureSize.x), _96.y * (buffer.u_ScreenParams.y / buffer.bgTextureSize.y)) + float2(0.5);
        float _358 = _122.x;
        float _365 = _122.y;
        _464 = bgTexture.sample(bgTextureSmplr, _122) * (((step(0.0, _358) * step(_358, 1.0)) * step(0.0, _365)) * step(_365, 1.0));
    }
    else
    {
        _464 = float4(0.0, 0.0, 0.0, _76);
    }
    float4 _135 = float4(buffer.sourceOpacity);
    float4 _140 = mix(_464, _73, _135) * buffer.bgBrightness;
    float4 _145 = blurTexture1.sample(blurTexture1Smplr, in.uv0);
    float4 _151 = blurTexture2.sample(blurTexture2Smplr, in.uv0);
    float3 _165 = float4(fma(_145.y, 0.0039215688593685626983642578125, _145.x), fma(_145.w, 0.0039215688593685626983642578125, _145.z), fma(_151.y, 0.0039215688593685626983642578125, _151.x), _479).xyz * buffer.GlowColor;
    float4 _433 = _481;
    _433.x = _165.x;
    float4 _435 = _433;
    _435.y = _165.y;
    float4 _437 = _435;
    _437.z = _165.z;
    float3 _176 = _437.xyz * buffer.brightness;
    float4 _439 = _481;
    _439.x = _176.x;
    float4 _441 = _439;
    _441.y = _176.y;
    float4 _443 = _441;
    _443.z = _176.z;
    float4 _199 = mix(_443, mix(_443, _73, _135), float4(buffer.glowUnderSource)) * (1.0 - buffer.lightBackground);
    if (buffer.combine == 1)
    {
        out.gl_FragColor = float4(_199.xyz + _140.xyz, _76);
    }
    else
    {
        if (buffer.combine == 2)
        {
            out.gl_FragColor = float4(_140.xyz * _199.xyz, _76);
        }
        else
        {
            if (buffer.combine == 3)
            {
                out.gl_FragColor = float4(abs(_199.xyz - _140.xyz), _76);
            }
            else
            {
                if (buffer.combine == 4)
                {
                    float _261 = _140.x;
                    float _465;
                    if (_261 < 0.5)
                    {
                        _465 = (2.0 * _261) * _199.x;
                    }
                    else
                    {
                        _465 = fma((1.0 - _261) * (-2.0), 1.0 - _199.x, 1.0);
                    }
                    float _285 = _140.y;
                    float _467;
                    if (_285 < 0.5)
                    {
                        _467 = (2.0 * _285) * _199.y;
                    }
                    else
                    {
                        _467 = fma((1.0 - _285) * (-2.0), 1.0 - _199.y, 1.0);
                    }
                    float _308 = _140.z;
                    float _469;
                    if (_308 < 0.5)
                    {
                        _469 = (2.0 * _308) * _199.z;
                    }
                    else
                    {
                        _469 = fma((1.0 - _308) * (-2.0), 1.0 - _199.z, 1.0);
                    }
                    out.gl_FragColor = float4(_465, _467, _469, _76);
                }
                else
                {
                    out.gl_FragColor = float4(fma(_140.xyz - float3(1.0), float3(1.0) - _199.xyz, float3(1.0)), _76);
                }
            }
        }
    }
    return out;
}

