#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

struct main0_out
{
    float4 gl_FragColor [[color(0)]];
};

struct main0_in
{
    float2 uv [[user(uv)]];
    float2 uv0 [[user(uv0)]];
    float2 uv1 [[user(uv1)]];
    float2 uv2 [[user(uv2)]];
    float2 uv3 [[user(uv3)]];
    float2 uv4 [[user(uv4)]];
};

fragment main0_out main0(main0_in in [[stage_in]], texture2d<float> u_maskTexture0 [[texture(0)]], texture2d<float> u_maskTexture1 [[texture(1)]], texture2d<float> u_maskTexture2 [[texture(2)]], texture2d<float> u_maskTexture3 [[texture(3)]], texture2d<float> u_maskTexture4 [[texture(4)]], texture2d<float> u_facialMaskTex [[texture(5)]], sampler u_maskTexture0Smplr [[sampler(0)]], sampler u_maskTexture1Smplr [[sampler(1)]], sampler u_maskTexture2Smplr [[sampler(2)]], sampler u_maskTexture3Smplr [[sampler(3)]], sampler u_maskTexture4Smplr [[sampler(4)]], sampler u_facialMaskTexSmplr [[sampler(5)]])
{
    main0_out out = {};
    float4 mask0 = u_maskTexture0.sample(u_maskTexture0Smplr, in.uv0);
    float4 mask1 = u_maskTexture1.sample(u_maskTexture1Smplr, in.uv1);
    float4 mask2 = u_maskTexture2.sample(u_maskTexture2Smplr, in.uv2);
    float4 mask3 = u_maskTexture3.sample(u_maskTexture3Smplr, in.uv3);
    float4 mask4 = u_maskTexture4.sample(u_maskTexture4Smplr, in.uv4);
    float r0 = mask0.x;
    float r1 = mask1.x;
    float r2 = mask2.x;
    float r3 = mask3.x;
    float r4 = mask4.x;
    if (any(fast::clamp(in.uv0, float2(0.0), float2(1.0)) != in.uv0))
    {
        r0 = 0.0;
    }
    if (any(fast::clamp(in.uv1, float2(0.0), float2(1.0)) != in.uv1))
    {
        r1 = 0.0;
    }
    if (any(fast::clamp(in.uv2, float2(0.0), float2(1.0)) != in.uv2))
    {
        r2 = 0.0;
    }
    if (any(fast::clamp(in.uv3, float2(0.0), float2(1.0)) != in.uv3))
    {
        r3 = 0.0;
    }
    if (any(fast::clamp(in.uv4, float2(0.0), float2(1.0)) != in.uv4))
    {
        r4 = 0.0;
    }
    float weight = fast::max(r0, fast::max(r1, fast::max(r2, fast::max(r3, r4))));
    float b = u_facialMaskTex.sample(u_facialMaskTexSmplr, in.uv).z;
    out.gl_FragColor = float4(weight, ((weight * b) * weight) * b, b, 1.0);
    return out;
}

