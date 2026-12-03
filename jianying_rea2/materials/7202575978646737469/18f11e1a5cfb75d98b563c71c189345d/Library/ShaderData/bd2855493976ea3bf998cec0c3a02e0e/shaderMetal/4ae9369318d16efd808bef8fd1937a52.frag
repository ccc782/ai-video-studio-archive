#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

struct buffer_t
{
    float u_GlowIntensity;
    float u_Exposure;
    float u_GlowIntensity2;
    float u_Exposure2;
    float u_GlowIntensity3;
    float u_Exposure3;
};

struct main0_out
{
    float4 gl_FragColor [[color(0)]];
};

struct main0_in
{
    float4 v_color [[user(v_color)]];
    float4 v_bloomPara [[user(v_bloomPara)]];
    float4 v_bloomPara2 [[user(v_bloomPara2)]];
    float2 v_local_uv [[user(v_local_uv)]];
    float2 v_screen_uv [[user(v_screen_uv)]];
    float2 m [[user(m)]];
    float2 n [[user(n)]];
};

fragment main0_out main0(main0_in in [[stage_in]], constant buffer_t& buffer, texture2d<float> _MainTex [[texture(0)]], texture2d<float> screen_Texture [[texture(1)]], texture2d<float> u_BloomTex2 [[texture(2)]], sampler _MainTexSmplr [[sampler(0)]], sampler screen_TextureSmplr [[sampler(1)]], sampler u_BloomTex2Smplr [[sampler(2)]])
{
    main0_out out = {};
    float2 _468 = (in.m + in.n) / (in.v_screen_uv * 2.0);
    float2 _476 = (in.m - in.n) / ((float2(1.0) - in.v_screen_uv) * 2.0);
    float _478 = _468.x;
    float _480 = _476.x;
    float _483 = _468.y;
    float _485 = _476.y;
    float2 _522 = (float2(fma(-(_478 + _480), 0.5, in.v_local_uv.x) / ((_478 - _480) * 0.5), fma(_483 + _485, 0.5, in.v_local_uv.y) / ((_483 - _485) * 0.5)) * 0.5) + float2(0.5);
    float _525 = 1.0 - _522.y;
    float2 _667 = _522;
    _667.y = _525;
    float4 _257 = _MainTex.sample(_MainTexSmplr, _667);
    float4 _262 = screen_Texture.sample(screen_TextureSmplr, _667);
    float4 _267 = u_BloomTex2.sample(u_BloomTex2Smplr, _667);
    float4 _724;
    float4 _725;
    if (in.v_bloomPara2.x > 0.5)
    {
        float3 _281 = (in.v_color.xyz * _262.w) * in.v_color.w;
        float4 _670 = _262;
        _670.x = _281.x;
        float4 _672 = _670;
        _672.y = _281.y;
        float4 _674 = _672;
        _674.z = _281.z;
        float3 _295 = (in.v_color.xyz * _267.w) * in.v_color.w;
        float4 _677 = _267;
        _677.x = _295.x;
        float4 _679 = _677;
        _679.y = _295.y;
        float4 _681 = _679;
        _681.z = _295.z;
        _725 = _681;
        _724 = _674;
    }
    else
    {
        _725 = _267;
        _724 = _262;
    }
    float4 _306 = (_724 * in.v_bloomPara.x) * 1.7999999523162841796875;
    float4 _310 = (_725 * in.v_bloomPara.x) * 1.7999999523162841796875;
    float4 _366 = fast::clamp(_257 * pow(pow(_257.w * buffer.u_GlowIntensity3, buffer.u_Exposure3), 0.4545454680919647216796875), float4(0.0), float4(1.0));
    float3 _372 = _366.xyz * 0.699999988079071044921875;
    float _539 = _372.z;
    float _540 = _372.y;
    float4 _559 = mix(float4(_539, _540, -1.0, 0.666666686534881591796875), float4(_540, _539, 0.0, -0.3333333432674407958984375), float4(step(_539, _540)));
    float _563 = _372.x;
    float _564 = _559.x;
    float4 _582 = mix(float4(_564, _559.yw, _563), float4(_563, _559.yz, _564), float4(step(_564, _563)));
    float _584 = _582.x;
    float _586 = _582.w;
    float _588 = _582.y;
    float _590 = _584 - fast::min(_586, _588);
    float4 _700 = _366;
    _700.x = abs(_582.z + ((_586 - _588) / fma(6.0, _590, 1.0000000133514319600180897396058e-10)));
    float3 _644 = mix(float3(1.0), fast::clamp(abs((fract(_700.xxx + float3(1.0, 0.666666686534881591796875, 0.3333333432674407958984375)) * 6.0) - float3(3.0)) - float3(1.0), float3(0.0), float3(1.0)), float3((_590 / (_584 + 1.0000000133514319600180897396058e-10)) * 0.75)) * (_584 * 1.39999997615814208984375);
    float4 _714 = _700;
    _714.x = _644.x;
    float4 _716 = _714;
    _716.y = _644.y;
    float4 _718 = _716;
    _718.z = _644.z;
    float4 _409 = fma(fast::clamp(_306 * pow(pow(_306.w * buffer.u_GlowIntensity, buffer.u_Exposure), 0.4545454680919647216796875), float4(0.0), float4(1.0)) - float4(1.0), float4(1.0) - fast::clamp(_310 * pow(pow(_310.w * buffer.u_GlowIntensity2, buffer.u_Exposure2), 0.4545454680919647216796875), float4(0.0), float4(1.0)), float4(1.0));
    out.gl_FragColor = fma(_718 - float4(1.0), float4(1.0) - _409, float4(1.0));
    out.gl_FragColor = _718 + (_409 * (1.0 - fast::clamp(_366.w, 0.0, 1.0)));
    float _432 = _522.x;
    out.gl_FragColor = (out.gl_FragColor * smoothstep(-0.0001000000047497451305389404296875, 0.01000000047497451305389404296875, _432)) * (1.0 - smoothstep(0.98,1.03, _432));
    out.gl_FragColor = (out.gl_FragColor * smoothstep(-0.0001000000047497451305389404296875, 0.01000000047497451305389404296875, _525)) * (1.0 - smoothstep(0.98,1.03, _525));
    return out;
}

