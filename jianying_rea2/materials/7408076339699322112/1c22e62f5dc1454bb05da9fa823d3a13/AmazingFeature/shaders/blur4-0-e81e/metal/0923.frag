#pragma clang diagnostic ignored "-Wmissing-prototypes"
#pragma clang diagnostic ignored "-Wmissing-braces"

#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

template<typename T, size_t Num>
struct spvUnsafeArray
{
    T elements[Num ? Num : 1];
    
    thread T& operator [] (size_t pos) thread
    {
        return elements[pos];
    }
    constexpr const thread T& operator [] (size_t pos) const thread
    {
        return elements[pos];
    }
    
    device T& operator [] (size_t pos) device
    {
        return elements[pos];
    }
    constexpr const device T& operator [] (size_t pos) const device
    {
        return elements[pos];
    }
    
    constexpr const constant T& operator [] (size_t pos) const constant
    {
        return elements[pos];
    }
    
    threadgroup T& operator [] (size_t pos) threadgroup
    {
        return elements[pos];
    }
    constexpr const threadgroup T& operator [] (size_t pos) const threadgroup
    {
        return elements[pos];
    }
};

struct buffer_t
{
    float valueFactor;
    float widthOffset;
    float heightOffset;
};

struct main0_out
{
    float4 gl_FragColor [[color(0)]];
};

struct main0_in
{
    float2 uv0 [[user(uv0)]];
};

static inline __attribute__((always_inline))
float4 processing_1pixel(thread float4& sum_value, thread const float& center_gray, thread const float2& coor, texture2d<float> inputTexture, sampler inputTextureSmplr, constant float& valueFactor)
{
    float3 tmp_color = inputTexture.sample(inputTextureSmplr, coor).xyz;
    float tmp_value_dis = tmp_color.y - center_gray;
    tmp_value_dis = 1.0 - fast::min((tmp_value_dis * tmp_value_dis) * valueFactor, 1.0);
    float4 _49 = sum_value;
    float3 _51 = _49.xyz + (tmp_color * tmp_value_dis);
    sum_value.x = _51.x;
    sum_value.y = _51.y;
    sum_value.z = _51.z;
    sum_value.w += tmp_value_dis;
    return sum_value;
}

fragment main0_out main0(main0_in in [[stage_in]], constant buffer_t& buffer, texture2d<float> inputTexture [[texture(0)]], texture2d<float> skinmaskTexture [[texture(1)]], sampler inputTextureSmplr [[sampler(0)]], sampler skinmaskTextureSmplr [[sampler(1)]])
{
    main0_out out = {};
    float3 centerColor = inputTexture.sample(inputTextureSmplr, in.uv0).xyz;
    float skinArea = skinmaskTexture.sample(skinmaskTextureSmplr, in.uv0).w;
    float3 resColor = centerColor;
    if (skinArea > 0.100000001490116119384765625)
    {
        spvUnsafeArray<float, 3> combined_scales;
        combined_scales[0] = 0.60000002384185791015625;
        combined_scales[1] = 1.2000000476837158203125;
        combined_scales[2] = 4.0;
        float2 unit_uv = float2(buffer.widthOffset, buffer.heightOffset) * 0.449999988079071044921875;
        float center_gray = centerColor.y;
        float4 sum_value = float4(0.0);
        for (int i = 0; i < 3; i++)
        {
            float2 scaled_uv = unit_uv * combined_scales[i];
            float2 textureShift0 = scaled_uv * float2(5.0, 0.0);
            float4 param = sum_value;
            float param_1 = center_gray;
            float2 param_2 = in.uv0 + textureShift0;
            float4 _146 = processing_1pixel(param, param_1, param_2, inputTexture, inputTextureSmplr, buffer.valueFactor);
            sum_value = _146;
            float4 param_3 = sum_value;
            float param_4 = center_gray;
            float2 param_5 = in.uv0 - textureShift0;
            float4 _155 = processing_1pixel(param_3, param_4, param_5, inputTexture, inputTextureSmplr, buffer.valueFactor);
            sum_value = _155;
            float2 textureShift1 = scaled_uv * float2(0.0, 5.0);
            float4 param_6 = sum_value;
            float param_7 = center_gray;
            float2 param_8 = in.uv0 + textureShift1;
            float4 _168 = processing_1pixel(param_6, param_7, param_8, inputTexture, inputTextureSmplr, buffer.valueFactor);
            sum_value = _168;
            float4 param_9 = sum_value;
            float param_10 = center_gray;
            float2 param_11 = in.uv0 - textureShift1;
            float4 _177 = processing_1pixel(param_9, param_10, param_11, inputTexture, inputTextureSmplr, buffer.valueFactor);
            sum_value = _177;
            float2 textureShift2 = scaled_uv * float2(3.0, 4.0);
            float4 param_12 = sum_value;
            float param_13 = center_gray;
            float2 param_14 = in.uv0 + textureShift2;
            float4 _191 = processing_1pixel(param_12, param_13, param_14, inputTexture, inputTextureSmplr, buffer.valueFactor);
            sum_value = _191;
            float4 param_15 = sum_value;
            float param_16 = center_gray;
            float2 param_17 = in.uv0 - textureShift2;
            float4 _200 = processing_1pixel(param_15, param_16, param_17, inputTexture, inputTextureSmplr, buffer.valueFactor);
            sum_value = _200;
            float4 param_18 = sum_value;
            float param_19 = center_gray;
            float2 param_20 = in.uv0 + float2(-textureShift2.x, textureShift2.y);
            float4 _214 = processing_1pixel(param_18, param_19, param_20, inputTexture, inputTextureSmplr, buffer.valueFactor);
            sum_value = _214;
            float4 param_21 = sum_value;
            float param_22 = center_gray;
            float2 param_23 = in.uv0 + float2(textureShift2.x, -textureShift2.y);
            float4 _228 = processing_1pixel(param_21, param_22, param_23, inputTexture, inputTextureSmplr, buffer.valueFactor);
            sum_value = _228;
            float2 textureShift3 = scaled_uv * float2(4.0, 3.0);
            float4 param_24 = sum_value;
            float param_25 = center_gray;
            float2 param_26 = in.uv0 + textureShift3;
            float4 _241 = processing_1pixel(param_24, param_25, param_26, inputTexture, inputTextureSmplr, buffer.valueFactor);
            sum_value = _241;
            float4 param_27 = sum_value;
            float param_28 = center_gray;
            float2 param_29 = in.uv0 - textureShift3;
            float4 _250 = processing_1pixel(param_27, param_28, param_29, inputTexture, inputTextureSmplr, buffer.valueFactor);
            sum_value = _250;
            float4 param_30 = sum_value;
            float param_31 = center_gray;
            float2 param_32 = in.uv0 + float2(-textureShift3.x, textureShift3.y);
            float4 _264 = processing_1pixel(param_30, param_31, param_32, inputTexture, inputTextureSmplr, buffer.valueFactor);
            sum_value = _264;
            float4 param_33 = sum_value;
            float param_34 = center_gray;
            float2 param_35 = in.uv0 + float2(textureShift3.x, -textureShift3.y);
            float4 _278 = processing_1pixel(param_33, param_34, param_35, inputTexture, inputTextureSmplr, buffer.valueFactor);
            sum_value = _278;
        }
        float4 _282 = sum_value;
        float3 _284 = _282.xyz + centerColor;
        sum_value.x = _284.x;
        sum_value.y = _284.y;
        sum_value.z = _284.z;
        sum_value.w += 1.0;
        resColor = sum_value.xyz / float3(sum_value.w);
    }
    out.gl_FragColor = float4(resColor, 1.0);
    return out;
}

