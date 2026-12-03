#pragma clang diagnostic ignored "-Wmissing-prototypes"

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
    float4 textureShift_1 [[user(textureShift_1)]];
    float4 textureShift_2 [[user(textureShift_2)]];
    float4 textureShift_3 [[user(textureShift_3)]];
    float4 textureShift_4 [[user(textureShift_4)]];
};

static inline __attribute__((always_inline))
float4 GaussianBlur(texture2d<float> u_inputTex, sampler u_inputTexSmplr, thread float2& uv, thread float4& textureShift_1, thread float4& textureShift_2, thread float4& textureShift_3, thread float4& textureShift_4)
{
    float4 curColor = u_inputTex.sample(u_inputTexSmplr, uv);
    float sum_weight = 0.180000007152557373046875;
    float4 sum = curColor * sum_weight;
    float4 neighborColor = u_inputTex.sample(u_inputTexSmplr, textureShift_1.xy);
    float sample_weight = 0.1500000059604644775390625;
    sum_weight += sample_weight;
    sum += (neighborColor * sample_weight);
    neighborColor = u_inputTex.sample(u_inputTexSmplr, textureShift_1.zw);
    sample_weight = 0.1500000059604644775390625;
    sum_weight += sample_weight;
    sum += (neighborColor * sample_weight);
    neighborColor = u_inputTex.sample(u_inputTexSmplr, textureShift_2.xy);
    sample_weight = 0.119999997317790985107421875;
    sum_weight += sample_weight;
    sum += (neighborColor * sample_weight);
    neighborColor = u_inputTex.sample(u_inputTexSmplr, textureShift_2.zw);
    sample_weight = 0.119999997317790985107421875;
    sum_weight += sample_weight;
    sum += (neighborColor * sample_weight);
    neighborColor = u_inputTex.sample(u_inputTexSmplr, textureShift_3.xy);
    sample_weight = 0.0900000035762786865234375;
    sum_weight += sample_weight;
    sum += (neighborColor * sample_weight);
    neighborColor = u_inputTex.sample(u_inputTexSmplr, textureShift_3.zw);
    sample_weight = 0.0900000035762786865234375;
    sum_weight += sample_weight;
    sum += (neighborColor * sample_weight);
    neighborColor = u_inputTex.sample(u_inputTexSmplr, textureShift_3.xy);
    sample_weight = 0.0500000007450580596923828125;
    sum_weight += sample_weight;
    sum += (neighborColor * sample_weight);
    neighborColor = u_inputTex.sample(u_inputTexSmplr, textureShift_4.zw);
    sample_weight = 0.0500000007450580596923828125;
    sum_weight += sample_weight;
    sum += (neighborColor * sample_weight);
    float4 res = sum / float4(sum_weight);
    return res;
}

static inline __attribute__((always_inline))
float4 highPassFilter(thread const float4& substractColor, texture2d<float> u_inputTex, sampler u_inputTexSmplr, thread float2& uv, thread float4& textureShift_1, thread float4& textureShift_2, thread float4& textureShift_3, thread float4& textureShift_4)
{
    float4 blurredColor = GaussianBlur(u_inputTex, u_inputTexSmplr, uv, textureShift_1, textureShift_2, textureShift_3, textureShift_4);
    float3 color = fast::clamp((substractColor.xyz - blurredColor.xyz) + float3(0.5), float3(0.0), float3(1.0));
    return float4(color, blurredColor.w);
}

static inline __attribute__((always_inline))
float4 blendLinearLight(thread const float4& a, thread const float4& b)
{
    return fast::clamp((b + (a * 2.0)) - float4(1.0), float4(0.0), float4(1.0));
}

fragment main0_out main0(main0_in in [[stage_in]], texture2d<float> u_inputTex [[texture(0)]], texture2d<float> u_substractTex [[texture(1)]], texture2d<float> u_lowFqTex [[texture(2)]], sampler u_inputTexSmplr [[sampler(0)]], sampler u_substractTexSmplr [[sampler(1)]], sampler u_lowFqTexSmplr [[sampler(2)]])
{
    main0_out out = {};
    float4 substractColor = u_substractTex.sample(u_substractTexSmplr, in.uv);
    float4 lowFqColor = u_lowFqTex.sample(u_lowFqTexSmplr, in.uv);
    float4 param = substractColor;
    float4 highPass = highPassFilter(param, u_inputTex, u_inputTexSmplr, in.uv, in.textureShift_1, in.textureShift_2, in.textureShift_3, in.textureShift_4);
    float4 param_1 = highPass;
    float4 param_2 = lowFqColor;
    float4 blendColor = blendLinearLight(param_1, param_2);
    out.gl_FragColor = float4(blendColor.xyz, highPass.w);
    return out;
}

