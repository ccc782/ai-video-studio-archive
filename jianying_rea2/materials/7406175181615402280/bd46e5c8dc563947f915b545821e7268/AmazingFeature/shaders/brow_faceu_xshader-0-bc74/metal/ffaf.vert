#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

struct buffer_t
{
    float4x4 uMVPMatrix;
    float4x4 uSTMatrix;
#if defined(USE_SEG)
    float4x4 uSegMatrix;
#endif
};

struct main0_out
{
    float2 texCoord [[user(texCoord)]];
    #if defined(BROWTHIN)
    float2 texCoord1 [[user(texCoord1)]];
    #endif
    float2 sucaiTexCoord [[user(sucaiTexCoord)]];
    #if defined(USE_SEG)
    float2 segCoord [[user(segCoord)]];
    #endif
    float4 gl_Position [[position]];
};

struct main0_in
{
    float2 attPosition [[attribute(0)]];
    #if defined(BROWTHIN)
    float2 attPosition1 [[attribute(1)]];
    #endif
    float2 attUV [[attribute(2)]];
};

vertex main0_out main0(main0_in in [[stage_in]], constant buffer_t& buffer)
{
    main0_out out = {};
    out.gl_Position = buffer.uMVPMatrix * float4(in.attPosition, 0.0, 1.0);
    out.texCoord = (out.gl_Position.xy * 0.5) + float2(0.5);
    #if defined(BROWTHIN)
    float4 coord0 = buffer.uMVPMatrix * float4(in.attPosition1, 0.0, 1.0);
    out.texCoord1 = (coord0.xy * 0.5) + float2(0.5);
    #endif
    float4 coord1 = buffer.uSTMatrix * float4(in.attUV, 0.0, 1.0);
    out.sucaiTexCoord = float2(coord1.x, 1.0 - coord1.y);
    #if defined(USE_SEG)
    out.segCoord = (buffer.uSegMatrix * float4(in.attPosition, 0.0, 1.0)).xy;
    #endif
    out.gl_Position.z = (out.gl_Position.z + out.gl_Position.w) * 0.5;       // Adjust clip-space for Metal
    return out;
}
