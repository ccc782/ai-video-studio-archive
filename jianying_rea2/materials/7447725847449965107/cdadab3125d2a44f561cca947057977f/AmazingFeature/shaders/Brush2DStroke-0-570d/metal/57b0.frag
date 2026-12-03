#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

struct buffer_t
{
    float hardness;
    float strokeSize;
    float colorA;
};

struct main0_out
{
    float4 gl_FragColor [[color(0)]];
};

struct main0_in
{
    float2 v_texcoord [[user(v_texcoord)]];
};

fragment main0_out main0(main0_in in [[stage_in]], constant buffer_t& buffer)
{
    main0_out out = {};
    float dist = distance(in.v_texcoord, float2(0.5));
    float shapeMask = 1.0 - smoothstep((0.5 * buffer.hardness) - (3.0 / buffer.strokeSize), 0.5, dist);
    float4 v_opacity_old = float4(0.4000000059604644775390625, 0.0, 0.0, 0.0);
    out.gl_FragColor = v_opacity_old * (shapeMask * buffer.colorA);
    return out;
}

