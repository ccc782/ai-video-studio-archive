#pragma clang diagnostic ignored "-Wmissing-prototypes"

#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

#ifdef AE_FACESEG_ENABLE
#define AE_SEG_ENABLE
#endif
#ifdef AE_TEETHSEG_ENABLE
#define AE_SEG_ENABLE
#endif

struct buffer_t
{
    float4x4 uMVP;
    float4x4 uModel;
    float4 u_ScreenParams; // built-in uniform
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
    float3 attPosition [[attribute(0)]];
    float2 attTexcoord0 [[attribute(1)]];
    float3 attPositionOffset [[attribute(2)]];
    float3 attNormal [[attribute(3)]];
};

static inline __attribute__((always_inline))
float GetRatio(thread const float2& texcoord)
{
    float min_x = 0.421875;
    float max_x = 0.578125;
    float min_y = 0.304688;
    float max_y = 0.578125;

    float r = 0.0;
    if (texcoord.x > min_x && texcoord.x < max_x && texcoord.y > min_y && texcoord.y < max_y)
    {
        r = 1.2;
    }
    return r;
}

vertex main0_out main0(main0_in in [[stage_in]], constant buffer_t& buffer)
{
    main0_out out = {};
    float4 v_sampling_pos = buffer.uMVP * float4(in.attPosition, 1.0);
    out.pos0 = (buffer.uModel * float4(in.attPosition, 1.0)).xyz;
    out.uv0 = in.attTexcoord0;
    out.normal0 = in.attNormal;
    out.uv1 = ((v_sampling_pos.xy / float2(v_sampling_pos.w)) * 0.5) + float2(0.5);

    float2 param = in.attTexcoord0;
    float offset_ratio = GetRatio(param);
    float4 homogeneous_pos = float4(in.attPosition + (in.attPositionOffset * offset_ratio), 1.0);
    out.gl_Position = buffer.uMVP * homogeneous_pos;

#ifdef AE_SEG_ENABLE
    float2 screenPosition = float2(out.uv1.x, 1.0 - out.uv1.y);
    screenPosition = screenPosition * buffer.u_ScreenParams.xy;
#endif
#ifdef AE_FACESEG_ENABLE
    out.faceUV = (buffer.uFaceSegMVP * float4(screenPosition.xy, 0.0, 1.0)).xy;
#endif
#ifdef AE_TEETHSEG_ENABLE
    out.teethUV = (buffer.uTeethSegMVP * float4(screenPosition.xy, 0.0, 1.0)).xy;
#endif
    out.gl_Position.z = (out.gl_Position.z + out.gl_Position.w) * 0.5;       // Adjust clip-space for Metal
    return out;
}

