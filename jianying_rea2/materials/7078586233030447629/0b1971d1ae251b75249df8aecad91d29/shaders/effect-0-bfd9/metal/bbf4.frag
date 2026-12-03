#pragma clang diagnostic ignored "-Wmissing-prototypes"

#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

struct buffer_t
{
    float4 _Scale2_Smoothing_AnimAlpha;
    float4 _Color1;
};

struct main0_out
{
    float4 gl_FragColor [[color(0)]];
};

struct main0_in
{
    float4 chcolor [[user(chcolor)]];
    float4 dis_grad [[user(dis_grad)]];
    float4 tex_ktv [[user(tex_ktv)]];
    float2 ktv_angle [[user(ktv_angle)]];
    float smoothing_fwidth [[user(smoothing_fwidth)]];
};

static inline __attribute__((always_inline))
float unpack16(thread const float2& color)
{
    return dot(color, float2(0.00390625, 1.0));
}

static inline __attribute__((always_inline))
float linearstep(thread const float& edge0, thread const float& edge1, thread const float& x)
{
    float t = (x - edge0) / (edge1 - edge0);
    return fast::clamp(t, 0.0, 1.0);
}

fragment main0_out main0(main0_in in [[stage_in]], constant buffer_t& buffer, texture2d<float> _MainTex [[texture(0)]], sampler _MainTexSmplr [[sampler(0)]])
{
    main0_out out = {};
    float scale2_Smoothing_AnimAlpha_x = buffer._Scale2_Smoothing_AnimAlpha.x;
    float scale2_Smoothing_AnimAlpha_y = buffer._Scale2_Smoothing_AnimAlpha.y;
    float smoothing = buffer._Scale2_Smoothing_AnimAlpha.z + in.smoothing_fwidth;
    float4 cc = buffer._Color1;
    float x = 0.0;
    float4 dis_tex = _MainTex.sample(_MainTexSmplr, in.dis_grad.xy);
    float2 param = dis_tex.zw;
    float distance_smooth = unpack16(param);
    float2 param_1 = dis_tex.xy;
    float distance_clear = unpack16(param_1);
    float ratio = smoothstep(0.0, 0.100000001490116119384765625, buffer._Scale2_Smoothing_AnimAlpha.z);
    float _distance = (distance_clear * (1.0 - ratio)) + (distance_smooth * ratio);
    float alpha = 1.0;
    float l = fast::clamp((1.0 - scale2_Smoothing_AnimAlpha_x) - smoothing, 0.0, 1.0);
    float param_2 = l;
    float param_3 = (1.0 - scale2_Smoothing_AnimAlpha_x) + smoothing;
    float param_4 = _distance;
    alpha *= (1.0 - linearstep(param_2, param_3, param_4));
    l = fast::clamp((1.0 - scale2_Smoothing_AnimAlpha_y) - smoothing, 0.0, 1.0);
    float param_5 = l;
    float param_6 = (1.0 - scale2_Smoothing_AnimAlpha_y) + smoothing;
    float param_7 = _distance;
    alpha *= linearstep(param_5, param_6, param_7);
    cc *= in.chcolor;
    float ktvDist = (in.dis_grad.z * in.ktv_angle.x) + (in.dis_grad.w * in.ktv_angle.y);
    float alpha_less = step(in.tex_ktv.w, 0.0);
    float alpha_greater = 1.0 - alpha_less;
    float ktv_right = step(ktvDist, in.tex_ktv.z);
    float ktv_alpha = ((1.0 - ktv_right) * alpha_less) + (ktv_right * alpha_greater);
    alpha *= ktv_alpha;
    out.gl_FragColor = float4((cc.xyz * alpha) * cc.w, cc.w * alpha);
    return out;
}

