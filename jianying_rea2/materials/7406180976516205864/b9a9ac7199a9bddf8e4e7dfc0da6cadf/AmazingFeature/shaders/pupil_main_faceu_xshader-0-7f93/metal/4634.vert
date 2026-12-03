#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

struct buffer_t
{
    float4x4 uMVPMatrix;
#ifdef USE_SEG
    float4x4 uSegMatrix;
#endif
};

struct main0_out
{
    float2 texCoord [[user(texCoord)]];
    float2 sucaiTexCoord [[user(sucaiTexCoord)]];
    float weight [[user(weight)]];
#ifdef USE_SEG
    float2 segCoord [[user(segCoord)]];
#endif
    float4 gl_Position [[position]];
};

struct main0_in
{
    float3 attPosition [[attribute(0)]];
    float3 attUV [[attribute(1)]];
};

vertex main0_out main0(main0_in in [[stage_in]], constant buffer_t& buffer [[buffer(0)]])
{
    main0_out out = {};
    
    out.gl_Position = buffer.uMVPMatrix * float4(in.attPosition.xy, 0.0, 1.0);
    
    // Calculate texCoord based on Position (NDC to UV)
    out.texCoord = (out.gl_Position.xy * 0.5) + float2(0.5);
    
    out.sucaiTexCoord = in.attUV.xy;
    
#ifdef USE_SEG
    out.segCoord = (buffer.uSegMatrix * float4(in.attPosition.xy, 0.0, 1.0)).xy;
#endif

    out.weight = in.attPosition.z;

    // Adjust clip-space for Metal (OpenGL [-1, 1] Z-range to Metal [0, 1] Z-range)
    out.gl_Position.z = (out.gl_Position.z + out.gl_Position.w) * 0.5;
    
    return out;
}
