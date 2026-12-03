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

fragment main0_out main0(main0_in in [[stage_in]], texture2d<float> u_inputTex [[texture(0)]], texture2d<float> u_faceMaskTex [[texture(1)]], sampler u_inputTexSmplr [[sampler(0)]], sampler u_faceMaskTexSmplr [[sampler(1)]])
{
    main0_out out = {};
    float4 curColor = u_inputTex.sample(u_inputTexSmplr, in.uv);
    float4 maskColor = u_faceMaskTex.sample(u_faceMaskTexSmplr, in.uv);
    float sum_weight = 0.180000007152557373046875 * maskColor.y;
    float4 sum = curColor * sum_weight;
    float face_mask_sum_weight = maskColor.y;
    float4 neighborColor = u_inputTex.sample(u_inputTexSmplr, in.textureShift_1.xy);
    float4 maskNeighborColor = u_faceMaskTex.sample(u_faceMaskTexSmplr, in.textureShift_1.xy);
    float sample_weight = 0.1500000059604644775390625 * maskNeighborColor.y;
    sum_weight += sample_weight;
    sum += (neighborColor * sample_weight);
    face_mask_sum_weight += maskNeighborColor.y;
    neighborColor = u_inputTex.sample(u_inputTexSmplr, in.textureShift_1.zw);
    maskNeighborColor = u_faceMaskTex.sample(u_faceMaskTexSmplr, in.textureShift_1.zw);
    sample_weight = 0.1500000059604644775390625 * maskNeighborColor.y;
    sum_weight += sample_weight;
    sum += (neighborColor * sample_weight);
    face_mask_sum_weight += maskNeighborColor.y;
    neighborColor = u_inputTex.sample(u_inputTexSmplr, in.textureShift_2.xy);
    maskNeighborColor = u_faceMaskTex.sample(u_faceMaskTexSmplr, in.textureShift_2.xy);
    sample_weight = 0.119999997317790985107421875 * maskNeighborColor.y;
    sum_weight += sample_weight;
    sum += (neighborColor * sample_weight);
    face_mask_sum_weight += maskNeighborColor.y;
    neighborColor = u_inputTex.sample(u_inputTexSmplr, in.textureShift_2.zw);
    maskNeighborColor = u_faceMaskTex.sample(u_faceMaskTexSmplr, in.textureShift_2.zw);
    sample_weight = 0.119999997317790985107421875 * maskNeighborColor.y;
    sum_weight += sample_weight;
    sum += (neighborColor * sample_weight);
    face_mask_sum_weight += maskNeighborColor.y;
    neighborColor = u_inputTex.sample(u_inputTexSmplr, in.textureShift_3.xy);
    maskNeighborColor = u_faceMaskTex.sample(u_faceMaskTexSmplr, in.textureShift_3.xy);
    sample_weight = 0.0900000035762786865234375 * maskNeighborColor.y;
    sum_weight += sample_weight;
    sum += (neighborColor * sample_weight);
    face_mask_sum_weight += maskNeighborColor.y;
    neighborColor = u_inputTex.sample(u_inputTexSmplr, in.textureShift_3.zw);
    maskNeighborColor = u_faceMaskTex.sample(u_faceMaskTexSmplr, in.textureShift_3.zw);
    sample_weight = 0.0900000035762786865234375 * maskNeighborColor.y;
    sum_weight += sample_weight;
    sum += (neighborColor * sample_weight);
    face_mask_sum_weight += maskNeighborColor.y;
    neighborColor = u_inputTex.sample(u_inputTexSmplr, in.textureShift_3.xy);
    maskNeighborColor = u_faceMaskTex.sample(u_faceMaskTexSmplr, in.textureShift_3.xy);
    sample_weight = 0.0500000007450580596923828125 * maskNeighborColor.y;
    sum_weight += sample_weight;
    sum += (neighborColor * sample_weight);
    face_mask_sum_weight += maskNeighborColor.y;
    neighborColor = u_inputTex.sample(u_inputTexSmplr, in.textureShift_4.zw);
    maskNeighborColor = u_faceMaskTex.sample(u_faceMaskTexSmplr, in.textureShift_4.zw);
    sample_weight = 0.0500000007450580596923828125 * maskNeighborColor.y;
    sum_weight += sample_weight;
    sum += (neighborColor * sample_weight);
    face_mask_sum_weight += maskNeighborColor.y;
    float4 res = sum / float4(sum_weight);
    out.gl_FragColor = float4(res.xyz, face_mask_sum_weight / 9.0);
    return out;
}

