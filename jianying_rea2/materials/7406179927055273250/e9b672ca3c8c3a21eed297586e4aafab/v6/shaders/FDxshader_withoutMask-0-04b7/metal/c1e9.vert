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
    float _surfaceWidth;
    float _surfaceHeight;
    float uDeformationRealStep;
    spvUnsafeArray<float2, 40> uDeformationStartPoint;
    spvUnsafeArray<float2, 40> uDeformationEndPoint;
    spvUnsafeArray<float, 40> uDeformationRadius;
    spvUnsafeArray<float, 40> uDeformationIntensity;
    float uIntensity;
};

struct main0_out
{
    float2 uv0 [[user(uv0)]];
    float4 gl_Position [[position]];
};

struct main0_in
{
    float3 position [[attribute(0)]];
    float2 texcoord0 [[attribute(1)]];
};

static inline __attribute__((always_inline))
float2 stretchFun(thread const float2& textureCoord, thread const float2& originPosition, thread const float2& targetPosition, thread const float& radius, thread const float& intensity)
{
    float2 offset = float2(0.0);
    float2 result = float2(0.0);
    float2 direction = targetPosition - originPosition;
    float lengthA = length(direction);
    float infect = distance(textureCoord, originPosition) / radius;
    infect = 1.0 - infect;
    infect = fast::clamp(infect, 0.0, 1.0);
    offset = (direction * infect) * intensity;
    result = textureCoord - offset;
    return result;
}

vertex main0_out main0(main0_in in [[stage_in]], constant buffer_t& buffer)
{
    main0_out out = {};
    out.gl_Position = float4(in.position.x, in.position.y, 0.0, 1.0);
    float2 x_y = float2(buffer._surfaceWidth, buffer._surfaceHeight);
    float2 curCoord = in.texcoord0 * x_y;
    float2 srcPoint = float2(0.0);
    float2 dstPoint = float2(0.0);
    int n = int(buffer.uDeformationRealStep);
    for (int i = 0; i < 100; i++)
    {
        if (i >= n)
        {
            break;
        }
        srcPoint = buffer.uDeformationStartPoint[i];
        dstPoint = buffer.uDeformationEndPoint[i];
        float2 param = curCoord;
        float2 param_1 = srcPoint;
        float2 param_2 = dstPoint;
        float param_3 = buffer.uDeformationRadius[i];
        float param_4 = buffer.uDeformationIntensity[i];
        curCoord = stretchFun(param, param_1, param_2, param_3, param_4);
    }
    out.uv0 = in.texcoord0 + (((curCoord / x_y) - in.texcoord0) * buffer.uIntensity);
    out.gl_Position.z = (out.gl_Position.z + out.gl_Position.w) * 0.5;       // Adjust clip-space for Metal
    return out;
}

