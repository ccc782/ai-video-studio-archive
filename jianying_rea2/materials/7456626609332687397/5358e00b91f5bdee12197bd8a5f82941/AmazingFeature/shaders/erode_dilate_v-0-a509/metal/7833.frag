#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

struct buffer_t
{
    float2 u_ScreenSize;
    float u_kernelSize;
};

struct main0_out
{
    float4 gl_FragColor [[color(0)]];
};

struct main0_in
{
    float2 uv0 [[user(uv0)]];
};

fragment main0_out main0(main0_in in [[stage_in]], constant buffer_t& buffer, texture2d<float> u_inputTex [[texture(0)]], texture2d<float> u_facialMaskTex [[texture(1)]], sampler u_inputTexSmplr [[sampler(0)]], sampler u_facialMaskTexSmplr [[sampler(1)]])
{
    main0_out out = {};
    float2 mySize = (buffer.u_ScreenSize / float2(fast::min(buffer.u_ScreenSize.x, buffer.u_ScreenSize.y))) * 240.0;
    float2 unit = float2(abs(buffer.u_kernelSize) / 15.0) / mySize;
    float4 last = u_inputTex.sample(u_inputTexSmplr, in.uv0);
    float resMax = last.x;
    float resMin = last.y;
    float ori = last.z;
    float res = ori;
    for (float i = 1.0; i <= 15.0; i += 1.0)
    {
        float4 tmp = u_inputTex.sample(u_inputTexSmplr, (in.uv0 + float2(0.0, i * unit.y)));
        resMax = fast::max(resMax, tmp.x);
        resMin = fast::min(resMin, tmp.y);
        tmp = u_inputTex.sample(u_inputTexSmplr, (in.uv0 + float2(0.0, (-i) * unit.y)));
        resMax = fast::max(resMax, tmp.x);
        resMin = fast::min(resMin, tmp.y);
    }
    if (buffer.u_kernelSize >= 0.0)
    {
        res = resMax;
    }
    else
    {
        res = resMin;
    }
    if (buffer.u_kernelSize < 0.0)
    {
        float diff = resMax - ori;
        res -= (diff * (abs(buffer.u_kernelSize) / 5.0));
        res = fast::clamp(res, 0.0, 1.0);
        res = pow(res, 1.0 + (abs(buffer.u_kernelSize) / 4.0));
    }
    float facialMask = u_facialMaskTex.sample(u_facialMaskTexSmplr, in.uv0).z;
    out.gl_FragColor = float4(res, res * facialMask, facialMask, 1.0);
    return out;
}

