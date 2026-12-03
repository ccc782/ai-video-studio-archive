#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

struct buffer_t
{
    float2 iResolution;
    float blurSize;
    float mysize;
    float ins;
};

struct main0_out
{
    float4 gl_FragColor [[color(0)]];
};

struct main0_in
{
    float2 uv0 [[user(uv0)]];
    float lastR [[user(lastR)]];
};

fragment main0_out main0(main0_in in [[stage_in]], constant buffer_t& buffer, texture2d<float> inputImageTexture [[texture(0)]], sampler inputImageTextureSmplr [[sampler(0)]])
{
    main0_out out = {};
    float _38 = buffer.iResolution.x / buffer.iResolution.y;
    int _211;
    float2 _212;
    float _213;
    float3 _214;
    float3 _215;
    _215 = float3(0.0);
    _214 = float3(0.0);
    _213 = 1.0;
    _212 = float2(0.0, (0.3499999940395355224609375 * buffer.blurSize) * (fast::max(buffer.iResolution.x, buffer.iResolution.y) / fast::min(buffer.iResolution.x, buffer.iResolution.y))) / buffer.iResolution;
    _211 = 0;
    float3 _175;
    float3 _179;
    float _183;
    float2 _210;
    for (; _211 < 120; _215 = _179, _214 = _175, _213 = _183, _212 = _210, _211++)
    {
        if (float(_211) > buffer.mysize)
        {
            break;
        }
        float2 _207 = _212;
        _207.x = _212.x * _38;
        float2 _108 = float2x2(float2(-0.737349987030029296875, 0.6753900051116943359375), float2(-0.6753900051116943359375, -0.737349987030029296875)) * _207;
        _210 = _108;
        _210.x = _108.x / _38;
        float _130 = _213 / in.lastR;
        float3 _141 = inputImageTexture.sample(inputImageTextureSmplr, (in.uv0 + (_210 * ((_213 - 1.0) * mix(1.5, 1.0, _130))))).xyz;
        float3 _170 = (((pow(_141, float3(9.0)) * 539.3499755859375) + float3(0.4000000059604644775390625)) * smoothstep(1.0, 0.89999997615814208984375, _130)) * fma(1.0 - buffer.ins, smoothstep(0.800000011920928955078125, 0.89999997615814208984375, _130), buffer.ins);
        _175 = fma(_141, _170, _214);
        _179 = _215 + (_170 * 1.0);
        _183 = _213 + (1.0 / _213);
    }
    out.gl_FragColor = float4(_214 / _215, inputImageTexture.sample(inputImageTextureSmplr, in.uv0).w);
    return out;
}

