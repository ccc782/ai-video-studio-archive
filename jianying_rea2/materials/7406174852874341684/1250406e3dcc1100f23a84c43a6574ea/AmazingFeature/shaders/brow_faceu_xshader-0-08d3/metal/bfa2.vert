#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

struct buffer_t
{
    float4x4 uMVPMatrix;
    float4x4 uSTMatrix;
#ifdef USE_SEG
    float4x4 uSegMatrix;
#endif
};

struct main0_out
{
    float2 texCoord [[user(texCoord)]];
#ifdef BROWTHIN
    float2 texCoord1 [[user(texCoord1)]];
#endif
    float2 sucaiTexCoord [[user(sucaiTexCoord)]];
#ifdef USE_SEG
    float2 segCoord [[user(segCoord)]];
#endif
    float4 gl_Position [[position]];
};

struct main0_in
{
    float2 attPosition [[attribute(0)]];
    float2 attPosition1 [[attribute(1)]];
    float2 attUV [[attribute(2)]];
};

vertex main0_out main0(main0_in in [[stage_in]], constant buffer_t& buffer [[buffer(0)]])
{
    main0_out out = {};
    
    // Calculate Position
    out.gl_Position = buffer.uMVPMatrix * float4(in.attPosition, 0.0, 1.0);
    
    // Calculate texCoord
    out.texCoord = (out.gl_Position.xy * 0.5) + float2(0.5);

#ifdef BROWTHIN
    // Calculate texCoord1 for BROWTHIN
    float4 coord0 = buffer.uMVPMatrix * float4(in.attPosition1, 0.0, 1.0);
    out.texCoord1 = (coord0.xy * 0.5) + float2(0.5);
#endif

    // Calculate sucaiTexCoord
    float4 coord1 = buffer.uSTMatrix * float4(in.attUV, 0.0, 1.0);
    out.sucaiTexCoord = float2(coord1.x, 1.0 - coord1.y);

#ifdef USE_SEG
    out.segCoord = (buffer.uSegMatrix * float4(in.attPosition, 0.0, 1.0)).xy;
#endif

    // Adjust clip-space for Metal
    out.gl_Position.z = (out.gl_Position.z + out.gl_Position.w) * 0.5;
    
    return out;
}