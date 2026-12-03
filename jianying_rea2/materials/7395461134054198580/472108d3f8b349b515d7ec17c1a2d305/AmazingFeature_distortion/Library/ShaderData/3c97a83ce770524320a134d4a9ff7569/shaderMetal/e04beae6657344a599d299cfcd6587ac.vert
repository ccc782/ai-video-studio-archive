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
    spvUnsafeArray<float, 40> uDeformationActionType;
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

vertex main0_out main0(main0_in in [[stage_in]], constant buffer_t& buffer)
{
    main0_out out = {};
    out.gl_Position = float4(in.position.x, in.position.y, 0.0, 1.0);
    float2 _141 = float2(buffer._surfaceWidth, buffer._surfaceHeight);
    int _155 = int(buffer.uDeformationRealStep);
    float2 _363;
    _363 = in.texcoord0 * _141;
    float2 _368;
    for (int _362 = 0; _362 < 100; _363 = _368, _362++)
    {
        if (_362 >= _155)
        {
            break;
        }
        if (abs(buffer.uDeformationActionType[_362]) < 0.001000000047497451305389404296875)
        {
            _368 = _363 - (((buffer.uDeformationEndPoint[_362] - buffer.uDeformationStartPoint[_362]) * fast::clamp(1.0 - (distance(_363, buffer.uDeformationStartPoint[_362]) / buffer.uDeformationRadius[_362]), 0.0, 1.0)) * buffer.uDeformationIntensity[_362]);
        }
        else
        {
            float2 _369;
            if (abs(buffer.uDeformationActionType[_362] - 1.0) < 0.001000000047497451305389404296875)
            {
                float _316 = distance(_363, buffer.uDeformationEndPoint[_362]) / buffer.uDeformationRadius[_362];
                _369 = buffer.uDeformationEndPoint[_362] + ((_363 - buffer.uDeformationEndPoint[_362]) * fast::clamp(fma(-buffer.uDeformationIntensity[_362], fma(-_316, _316, 1.0), 1.0), 0.0, 1.0));
            }
            else
            {
                float2 _370;
                if (abs(buffer.uDeformationActionType[_362] - 2.0) < 0.001000000047497451305389404296875)
                {
                    float _343 = distance(_363, buffer.uDeformationEndPoint[_362]) / buffer.uDeformationRadius[_362];
                    _370 = buffer.uDeformationEndPoint[_362] + ((_363 - buffer.uDeformationEndPoint[_362]) / float2(fast::clamp(fma(-buffer.uDeformationIntensity[_362], fma(-_343, _343, 1.0), 1.0), 9.9999997473787516355514526367188e-05, 1.0)));
                }
                else
                {
                    _370 = _363;
                }
                _369 = _370;
            }
            _368 = _369;
        }
    }
    out.uv0 = in.texcoord0 + (((_363 / _141) - in.texcoord0) * buffer.uIntensity);
    out.gl_Position.z = (out.gl_Position.z + out.gl_Position.w) * 0.5;       // Adjust clip-space for Metal
    return out;
}

