#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

struct buffer_t
{
    float4x4 uMVP;
    float4x4 uModel;
    float4 u_ScreenParams;
#ifdef AE_FACESEG_ENABLE
    float4x4 uFaceSegMVP;
#endif
#ifdef AE_TEETHSEG_ENABLE
    float4x4 uTeethSegMVP;
#endif
};

struct main0_out
{
    float3 pos0 [[user(pos0)]];
    float2 uv0 [[user(uv0)]];
    float2 uv1 [[user(uv1)]];
    float3 normal0 [[user(normal0)]];
#ifdef AE_FACESEG_ENABLE
    float2 faceUV [[user(faceUV)]];
#endif
#ifdef AE_TEETHSEG_ENABLE
    float2 teethUV [[user(teethUV)]];
#endif
    float4 gl_Position [[position]];
};

struct main0_in
{
    float4 attPosition [[attribute(0)]];
    float2 attTexcoord0 [[attribute(1)]];
    float3 attNormal [[attribute(2)]];
};

vertex main0_out main0(main0_in in [[stage_in]], constant buffer_t& buffer)
{
    main0_out out = {};
    out.gl_Position = buffer.uMVP * in.attPosition;
    out.pos0 = (buffer.uModel * in.attPosition).xyz;
    out.uv0 = in.attTexcoord0;
    out.normal0 = in.attNormal;
    out.uv1 = ((out.gl_Position.xy / float2(out.gl_Position.w)) * 0.5) + float2(0.5);

#if defined(AE_FACESEG_ENABLE) || defined(AE_TEETHSEG_ENABLE)
    float2 screenPosition = float2(out.uv1.x, 1.0 - out.uv1.y);
    screenPosition *= buffer.u_ScreenParams.xy;
#endif
#ifdef AE_FACESEG_ENABLE
    out.faceUV = (buffer.uFaceSegMVP * float4(screenPosition, 0.0, 1.0)).xy;
#endif
#ifdef AE_TEETHSEG_ENABLE
    out.teethUV = (buffer.uTeethSegMVP * float4(screenPosition, 0.0, 1.0)).xy;
#endif
    out.gl_Position.z = (out.gl_Position.z + out.gl_Position.w) * 0.5;       // Adjust clip-space for Metal
    return out;
}

