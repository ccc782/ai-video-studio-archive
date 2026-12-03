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
    float u_radius;
    float2 u_texelStep;
    float u_threshold;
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
float4 medianFilter(texture2d<float> u_inputTex, sampler u_inputTexSmplr, thread float2& uv0, constant float& u_radius, constant float2& u_texelStep, constant float& u_threshold)
{
    float4 oriColor = u_inputTex.sample(u_inputTexSmplr, uv0);
    if (oriColor.w <= 0.0199999995529651641845703125)
    {
        return oriColor;
    }
    int counter = 0;
    spvUnsafeArray<int, 256> hist_r;
    spvUnsafeArray<int, 256> hist_g;
    spvUnsafeArray<int, 256> hist_b;
    for (int i = 0; i < 256; i++)
    {
        hist_r[i] = 0;
        hist_g[i] = 0;
        hist_b[i] = 0;
    }
    int4 oriHistIndex = int4(floor(oriColor * float4(255.0)));
    hist_r[oriHistIndex.x]++;
    hist_g[oriHistIndex.y]++;
    hist_b[oriHistIndex.z]++;
    counter++;
    int blockSize = (int(u_radius) * 2) + 1;
    int halfBlock = blockSize / 2;
    int _105 = -halfBlock;
    for (int y = _105; y <= halfBlock; y++)
    {
        int _116 = -halfBlock;
        for (int x = _116; x <= halfBlock; x++)
        {
            if ((x == 0) && (y == 0))
            {
                continue;
            }
            float2 clampedUV = fast::clamp(uv0 + float2(u_texelStep.x * float(x), u_texelStep.y * float(y)), float2(0.0), float2(1.0));
            float4 color = u_inputTex.sample(u_inputTexSmplr, clampedUV);
            if (color.w > 0.0199999995529651641845703125)
            {
                int4 histIndex = int4(floor(color * float4(255.0)));
                hist_r[histIndex.x]++;
                hist_g[histIndex.y]++;
                hist_b[histIndex.z]++;
                counter++;
            }
        }
    }
    int mid = counter / 2;
    float r = 0.0;
    float g = 0.0;
    float b = 0.0;
    int4 sum = int4(0);
    for (int i_1 = 0; i_1 < 256; i_1++)
    {
        sum += int4(hist_r[i_1], hist_g[i_1], hist_b[i_1], 0);
        if (sum.x > mid)
        {
            r = float(i_1) / 255.0;
            sum.x = 0;
        }
        if (sum.y > mid)
        {
            g = float(i_1) / 255.0;
            sum.y = 0;
        }
        if (sum.z > mid)
        {
            b = float(i_1) / 255.0;
            sum.z = 0;
        }
    }
    if (abs(r - oriColor.x) < u_threshold)
    {
        r = oriColor.x;
    }
    if (abs(g - oriColor.y) < u_threshold)
    {
        g = oriColor.y;
    }
    if (abs(b - oriColor.z) < u_threshold)
    {
        b = oriColor.z;
    }
    return float4(r, g, b, oriColor.w);
}

fragment main0_out main0(main0_in in [[stage_in]], constant buffer_t& buffer, texture2d<float> u_inputTex [[texture(0)]], sampler u_inputTexSmplr [[sampler(0)]])
{
    main0_out out = {};
    out.gl_FragColor = medianFilter(u_inputTex, u_inputTexSmplr, in.uv0, buffer.u_radius, buffer.u_texelStep, buffer.u_threshold);
    return out;
}

