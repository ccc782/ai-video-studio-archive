#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

struct buffer_t
{
    float timek;
    float diameter;
    float edgeR;
    float ratio;
    float2 pos;
    int flag;
};

struct main0_out
{
    float4 gl_FragColor [[color(0)]];
};

struct main0_in
{
    float2 uv [[user(uv)]];
};

fragment main0_out main0(main0_in in [[stage_in]], constant buffer_t& buffer)
{
    main0_out out = {};
    if (buffer.timek < 0.0199999995529651641845703125)
    {
        out.gl_FragColor = float4(0.0);
    }
    else
    {
        float _32 = buffer.diameter * 0.5;
        float _37 = _32 * buffer.edgeR;
        if (buffer.flag == 1)
        {
            out.gl_FragColor = float4(smoothstep(_37 * _37, _32 * _32, pow(fma(in.uv.x, buffer.ratio, -(buffer.pos.x * buffer.ratio)), 2.0) + pow(in.uv.y - buffer.pos.y, 2.0)), 0.0, 0.0, 1.0);
        }
        else
        {
            out.gl_FragColor = float4(0.0);
        }
    }
    return out;
}

