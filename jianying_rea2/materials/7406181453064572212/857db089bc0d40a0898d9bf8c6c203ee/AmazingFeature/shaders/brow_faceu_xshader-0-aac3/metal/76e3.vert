#include <metal_stdlib>
#include <simd/simd.h>

#ifndef BROWTHIN
#define BROWTHIN 1
#endif

#ifndef USE_SEG
#define USE_SEG 1
#endif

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
#ifdef BROWTHIN
    float2 attPosition1 [[attribute(1)]];
#endif
    float2 attUV [[attribute(2)]];
};

vertex main0_out main0(main0_in in [[stage_in]], constant buffer_t& buffer)
{
    main0_out out = {};
    out.gl_Position = buffer.uMVPMatrix * float4(in.attPosition, 0.0, 1.0);
    out.texCoord = (out.gl_Position.xy * 0.5) + float2(0.5);
#ifdef BROWTHIN
    float4 coord0 = buffer.uMVPMatrix * float4(in.attPosition1, 0.0, 1.0);
    out.texCoord1 = (coord0.xy * 0.5) + float2(0.5);
#endif
    float4 coord1 = buffer.uSTMatrix * float4(in.attUV, 0.0, 1.0);
    out.sucaiTexCoord = float2(coord1.x, 1.0 - coord1.y);
#ifdef USE_SEG
    out.segCoord = (buffer.uSegMatrix * float4(in.attPosition, 0.0, 1.0)).xy;
#endif
    out.gl_Position.z = (out.gl_Position.z + out.gl_Position.w) * 0.5;       // Adjust clip-space for Metal
    return out;
}
