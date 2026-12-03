#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

struct buffer_t
{
    float u_radius;
    float u_gamma;
    float u_AngleX;
    float4 u_ScreenParams;
};

constant float4 _412 = {};

struct main0_out
{
    float4 gl_FragColor [[color(0)]];
};

struct main0_in
{
    float2 uv0 [[user(uv0)]];
    float4 v_bloomPara [[user(v_bloomPara)]];
};

fragment main0_out main0(main0_in in [[stage_in]], constant buffer_t& buffer, texture2d<float> u_InputTex8 [[texture(0)]], sampler u_InputTex8Smplr [[sampler(0)]])
{
    main0_out out = {};
    float _189 = buffer.u_AngleX * 0.01745329238474369049072265625;
    float _217 = in.v_bloomPara.y * buffer.u_radius;
    float _219 = fast::max(_217 * 0.25, 1.0);
    float _230 = _217 / _219;
    float2 _276 = (float2(cos(_189), sin(_189)) / ((buffer.u_ScreenParams.xy * 720.0) / float2(fast::min(buffer.u_ScreenParams.x, buffer.u_ScreenParams.y)))) * _219;
    float4 _279 = u_InputTex8.sample(u_InputTex8Smplr, in.uv0);
    float4 _283 = float4(buffer.u_gamma);
    float4 _392;
    float4 _393;
    _393 = float4(1.0);
    _392 = float4(0.0);
    float4 _342;
    float4 _389;
    for (int _391 = 1; _391 <= 1000; _393 = _389, _392 = _342, _391++)
    {
        float _296 = float(_391);
        if (_296 > _230)
        {
            break;
        }
        float _332 = _296 / _230;
        float _386 = exp(((_332 * (-8.0)) * (_332 * 16.0)) * 0.0625);
        _342 = _392 + ((pow(u_InputTex8.sample(u_InputTex8Smplr, (in.uv0 + (_276 * _296))), _283) + pow(u_InputTex8.sample(u_InputTex8Smplr, (in.uv0 + (_276 * float(-_391)))), _283)) * _386);
        _389 = _412;
        _389.w = fma(_386, 2.0, _393.w);
    }
    out.gl_FragColor = pow((_392 + (pow(_279, _283) * 1.0)) / float4(_393.w), float4(1.0 / buffer.u_gamma));
    return out;
}

