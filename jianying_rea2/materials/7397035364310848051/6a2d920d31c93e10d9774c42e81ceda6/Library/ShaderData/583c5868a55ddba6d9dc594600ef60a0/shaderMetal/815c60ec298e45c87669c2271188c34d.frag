#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

struct buffer_t
{
    float u_radius;
    float u_gamma;
    float u_GlowIntensity;
    int u_blendType;
};

struct main0_out
{
    float4 gl_FragColor [[color(0)]];
};

struct main0_in
{
    float2 uv0 [[user(uv0)]];
    float4 v_color [[user(v_color)]];
    float4 v_bloomPara [[user(v_bloomPara)]];
    float4 v_bloomPara2 [[user(v_bloomPara2)]];
    float2 v_local_uv [[user(v_local_uv)]];
    float2 v_screen_uv [[user(v_screen_uv)]];
    float2 m [[user(m)]];
    float2 n [[user(n)]];
};

fragment main0_out main0(main0_in in [[stage_in]], constant buffer_t& buffer, texture2d<float> _MainTex [[texture(0)]], texture2d<float> u_GlowBlurTex1 [[texture(1)]], texture2d<float> u_GlowBlurTex2 [[texture(2)]], texture2d<float> u_GlowBlurTex3 [[texture(3)]], texture2d<float> u_GlowBlurTex4 [[texture(4)]], texture2d<float> u_GlowBlurTex5 [[texture(5)]], texture2d<float> u_GlowBlurTex6 [[texture(6)]], texture2d<float> u_GlowBlurTex7 [[texture(7)]], texture2d<float> u_GlowBlurTex8 [[texture(8)]], sampler _MainTexSmplr [[sampler(0)]], sampler u_GlowBlurTex1Smplr [[sampler(1)]], sampler u_GlowBlurTex2Smplr [[sampler(2)]], sampler u_GlowBlurTex3Smplr [[sampler(3)]], sampler u_GlowBlurTex4Smplr [[sampler(4)]], sampler u_GlowBlurTex5Smplr [[sampler(5)]], sampler u_GlowBlurTex6Smplr [[sampler(6)]], sampler u_GlowBlurTex7Smplr [[sampler(7)]], sampler u_GlowBlurTex8Smplr [[sampler(8)]])
{
    main0_out out = {};
    float2 _612 = (in.m + in.n) / (in.v_screen_uv * 2.0);
    float2 _620 = (in.m - in.n) / ((float2(1.0) - in.v_screen_uv) * 2.0);
    float _622 = _612.x;
    float _624 = _620.x;
    float _627 = _612.y;
    float _629 = _620.y;
    float2 _666 = (float2(fma(-(_622 + _624), 0.5, in.v_local_uv.x) / ((_622 - _624) * 0.5), fma(_627 + _629, 0.5, in.v_local_uv.y) / ((_627 - _629) * 0.5)) * 0.5) + float2(0.5);
    float2 _694 = _666;
    _694.y = 1.0 - _666.y;
    float _111 = in.v_bloomPara.y * buffer.u_radius;
    float4 _120 = _MainTex.sample(_MainTexSmplr, _694);
    float4 _126 = u_GlowBlurTex1.sample(u_GlowBlurTex1Smplr, in.uv0);
    float4 _131 = u_GlowBlurTex2.sample(u_GlowBlurTex2Smplr, in.uv0);
    float4 _136 = u_GlowBlurTex3.sample(u_GlowBlurTex3Smplr, in.uv0);
    float4 _141 = u_GlowBlurTex4.sample(u_GlowBlurTex4Smplr, in.uv0);
    float4 _146 = u_GlowBlurTex5.sample(u_GlowBlurTex5Smplr, in.uv0);
    float4 _151 = u_GlowBlurTex6.sample(u_GlowBlurTex6Smplr, in.uv0);
    float4 _156 = u_GlowBlurTex7.sample(u_GlowBlurTex7Smplr, in.uv0);
    float4 _161 = u_GlowBlurTex8.sample(u_GlowBlurTex8Smplr, in.uv0);
    float4 _166 = fast::clamp(_126, float4(0.0), float4(1.0));
    float4 _171 = fast::clamp(_131, float4(0.0), float4(1.0));
    float4 _176 = fast::clamp(_136, float4(0.0), float4(1.0));
    float4 _181 = fast::clamp(_141, float4(0.0), float4(1.0));
    float4 _186 = fast::clamp(_146, float4(0.0), float4(1.0));
    float4 _191 = fast::clamp(_151, float4(0.0), float4(1.0));
    float4 _196 = fast::clamp(_156, float4(0.0), float4(1.0));
    float4 _201 = fast::clamp(_161, float4(0.0), float4(1.0));
    float4 _761;
    float4 _762;
    float4 _763;
    float4 _764;
    float4 _765;
    float4 _766;
    float4 _767;
    float4 _768;
    if (in.v_bloomPara2.x > 0.5)
    {
        float3 _221 = (in.v_color.xyz * _166.w) * in.v_color.w;
        float4 _697 = _166;
        _697.x = _221.x;
        float4 _699 = _697;
        _699.y = _221.y;
        float4 _701 = _699;
        _701.z = _221.z;
        float3 _236 = (in.v_color.xyz * _171.w) * in.v_color.w;
        float4 _704 = _171;
        _704.x = _236.x;
        float4 _706 = _704;
        _706.y = _236.y;
        float4 _708 = _706;
        _708.z = _236.z;
        float3 _250 = (in.v_color.xyz * _176.w) * in.v_color.w;
        float4 _711 = _176;
        _711.x = _250.x;
        float4 _713 = _711;
        _713.y = _250.y;
        float4 _715 = _713;
        _715.z = _250.z;
        float3 _264 = (in.v_color.xyz * _181.w) * in.v_color.w;
        float4 _718 = _181;
        _718.x = _264.x;
        float4 _720 = _718;
        _720.y = _264.y;
        float4 _722 = _720;
        _722.z = _264.z;
        float3 _278 = (in.v_color.xyz * _186.w) * in.v_color.w;
        float4 _725 = _186;
        _725.x = _278.x;
        float4 _727 = _725;
        _727.y = _278.y;
        float4 _729 = _727;
        _729.z = _278.z;
        float3 _292 = (in.v_color.xyz * _191.w) * in.v_color.w;
        float4 _732 = _191;
        _732.x = _292.x;
        float4 _734 = _732;
        _734.y = _292.y;
        float4 _736 = _734;
        _736.z = _292.z;
        float3 _306 = (in.v_color.xyz * _196.w) * in.v_color.w;
        float4 _739 = _196;
        _739.x = _306.x;
        float4 _741 = _739;
        _741.y = _306.y;
        float4 _743 = _741;
        _743.z = _306.z;
        float3 _320 = (in.v_color.xyz * _201.w) * in.v_color.w;
        float4 _746 = _201;
        _746.x = _320.x;
        float4 _748 = _746;
        _748.y = _320.y;
        float4 _750 = _748;
        _750.z = _320.z;
        _768 = _750;
        _767 = _743;
        _766 = _736;
        _765 = _729;
        _764 = _722;
        _763 = _715;
        _762 = _708;
        _761 = _701;
    }
    else
    {
        _768 = _201;
        _767 = _196;
        _766 = _191;
        _765 = _186;
        _764 = _181;
        _763 = _176;
        _762 = _171;
        _761 = _166;
    }
    float4 _330 = float4(buffer.u_gamma);
    float4 _331 = pow(_761, _330);
    float4 _335 = pow(_762, _330);
    float4 _339 = pow(_763, _330);
    float4 _343 = pow(_764, _330);
    float4 _347 = pow(_765, _330);
    float4 _351 = pow(_766, _330);
    float4 _355 = pow(_767, _330);
    float4 _359 = pow(_768, _330);
    float _369 = buffer.u_GlowIntensity * in.v_bloomPara.x;
    float4 _774;
    if (buffer.u_blendType == 0)
    {
        _774 = fma(fast::clamp(pow(fma(fma(fma(fma(fma(fma(fma(_331 - float4(1.0), float4(1.0) - ((_335 * 1.5) * smoothstep(0.0, 1.0, _111)), float4(1.0)) - float4(1.0), float4(1.0) - ((_339 * 1.4500000476837158203125) * smoothstep(1.0, 2.0, _111)), float4(1.0)) - float4(1.0), float4(1.0) - ((_343 * 1.39999997615814208984375) * smoothstep(2.0, 3.0, _111)), float4(1.0)) - float4(1.0), float4(1.0) - ((_347 * 1.2999999523162841796875) * smoothstep(3.0, 4.0, _111)), float4(1.0)) - float4(1.0), float4(1.0) - ((_351 * 1.2000000476837158203125) * smoothstep(4.0, 5.0, _111)), float4(1.0)) - float4(1.0), float4(1.0) - ((_355 * 1.10000002384185791015625) * smoothstep(5.0, 6.0, _111)), float4(1.0)) - float4(1.0), float4(1.0) - ((_359 * 1.0) * smoothstep(6.0, 7.0, _111)), float4(1.0)) * _369, float4(1.0 / buffer.u_gamma)), float4(0.0), float4(1.0)) - float4(1.0), float4(1.0) - _120, float4(1.0));
    }
    else
    {
        _774 = fast::clamp(pow((((((((_331 + ((_335 * 1.5) * smoothstep(0.0, 1.0, _111))) + ((_339 * 1.4500000476837158203125) * smoothstep(1.0, 2.0, _111))) + ((_343 * 1.39999997615814208984375) * smoothstep(2.0, 3.0, _111))) + ((_347 * 1.2999999523162841796875) * smoothstep(3.0, 4.0, _111))) + ((_351 * 1.2000000476837158203125) * smoothstep(4.0, 5.0, _111))) + ((_355 * 1.10000002384185791015625) * smoothstep(5.0, 6.0, _111))) + ((_359 * 1.0) * smoothstep(6.0, 7.0, _111))) * _369, float4(1.0 / buffer.u_gamma)), float4(0.0), float4(1.0)) + _120;
    }
    float _565 = _120.w;
    float3 _771;
    if (_565 > 0.0)
    {
        _771 = _120.xyz / float3(_565);
    }
    else
    {
        _771 = _120.xyz;
    }
    float4 _754 = _120;
    _754.x = _771.x;
    float4 _756 = _754;
    _756.y = _771.y;
    float4 _758 = _756;
    _758.z = _771.z;
    out.gl_FragColor = (_758 * _565) + (_774 * (1.0 - _565));
    return out;
}

