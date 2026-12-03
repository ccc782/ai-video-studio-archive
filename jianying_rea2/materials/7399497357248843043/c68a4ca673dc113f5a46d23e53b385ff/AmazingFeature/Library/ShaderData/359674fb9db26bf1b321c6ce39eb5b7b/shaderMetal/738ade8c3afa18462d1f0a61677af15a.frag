#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

struct buffer_t
{
    float Alpha;
};

constant float4 _226 = {};

struct main0_out
{
    float4 FragColor [[color(0)]];
};

struct main0_in
{
    float2 uv0 [[user(uv0)]];
};

fragment main0_out main0(main0_in in [[stage_in]], constant buffer_t& buffer, texture2d<float> u_a [[texture(0)]], texture2d<float> u_b [[texture(1)]], texture2d<float> u_yuv [[texture(2)]], texture2d<float> u_inputTexture [[texture(3)]], sampler u_aSmplr [[sampler(0)]], sampler u_bSmplr [[sampler(1)]], sampler u_yuvSmplr [[sampler(2)]], sampler u_inputTextureSmplr [[sampler(3)]])
{
    main0_out out = {};
    float4 _70 = u_a.sample(u_aSmplr, in.uv0);
    float4 _75 = u_b.sample(u_bSmplr, in.uv0);
    float4 _80 = u_yuv.sample(u_yuvSmplr, in.uv0);
    float4 _191 = _226;
    _191.x = fma(_70.x, _80.x, _75.x);
    float4 _196 = _191;
    _196.y = fma(_70.y, _80.y, _75.y);
    float4 _201 = _196;
    _201.z = fma(_70.z, _80.z, _75.z);
    float4 _112 = u_inputTexture.sample(u_inputTextureSmplr, in.uv0);
    float3 _159 = _201.xyz - float3(0.0, 0.5, 0.5);
    float _161 = _159.x;
    float _164 = _159.z;
    float _171 = _159.y;
    float4 _211 = float4(0.0, 0.0, 0.0, _112.w);
    _211.x = fma(_164, 1.54779994487762451171875, _161);
    float4 _213 = _211;
    _213.y = fma(_164, -0.468100011348724365234375, fma(_171, -0.1872999966144561767578125, _161));
    float4 _215 = _213;
    _215.z = fma(_171, 1.85559999942779541015625, _161);
    float4 _222;
    if (buffer.Alpha < 0.999989986419677734375)
    {
        float3 _142 = mix(_112.xyz, _215.xyz, float3(buffer.Alpha));
        float4 _217 = _215;
        _217.x = _142.x;
        float4 _219 = _217;
        _219.y = _142.y;
        float4 _221 = _219;
        _221.z = _142.z;
        _222 = _221;
    }
    else
    {
        _222 = _215;
    }
    out.FragColor = fast::clamp(_222, float4(0.0), float4(1.0));
    return out;
}

