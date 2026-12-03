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
    float2 sucaiTexCoord [[user(sucaiTexCoord)]];
#ifdef USE_SEG
    float2 segCoord [[user(segCoord)]];
#endif
    float4 gl_Position [[position]];
};

struct main0_in
{
    float2 attPosition [[attribute(0)]];
    float2 attUV [[attribute(1)]];
};

vertex main0_out main0(main0_in in [[stage_in]], constant buffer_t& buffer [[buffer(0)]])
{
    main0_out out = {};
    
    // Calculate Position
    out.gl_Position = buffer.uMVPMatrix * float4(in.attPosition, 0.0, 1.0);
    
    // Calculate texCoord based on Position (NDC to UV)
    out.texCoord = (out.gl_Position.xy * 0.5) + float2(0.5);
    
    // Calculate sucaiTexCoord
    float4 coord = buffer.uSTMatrix * float4(in.attUV, 0.0, 1.0);
    out.sucaiTexCoord = float2(coord.x, 1.0 - coord.y);
    
#ifdef USE_SEG
    out.segCoord = (buffer.uSegMatrix * float4(in.attPosition, 0.0, 1.0)).xy;
#endif

    // Adjust clip-space for Metal (OpenGL [-1, 1] Z-range to Metal [0, 1] Z-range)
    out.gl_Position.z = (out.gl_Position.z + out.gl_Position.w) * 0.5;
    
    return out;
}