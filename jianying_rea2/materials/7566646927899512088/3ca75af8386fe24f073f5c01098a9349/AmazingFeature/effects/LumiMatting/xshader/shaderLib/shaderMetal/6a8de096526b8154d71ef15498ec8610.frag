#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

struct buffer_t
{
    int u_lineType;
};

struct main0_out
{
    float4 o_fragColor [[color(0)]];
};

struct main0_in
{
    float2 fTexCoord [[user(locn0)]];
    float dist [[user(locn2)]];
};

fragment main0_out main0(main0_in in [[stage_in]], constant buffer_t& buffer)
{
    main0_out out = {};
    out.o_fragColor = float4(in.dist);
    if (buffer.u_lineType == 1)
    {
        out.o_fragColor.w = smoothstep(1.0, 0.89999997615814208984375, abs(in.fTexCoord.x));
    }
    else
    {
        out.o_fragColor.w = smoothstep(0.5, 0.449999988079071044921875, distance(in.fTexCoord, float2(0.5)));
    }
    return out;
}

