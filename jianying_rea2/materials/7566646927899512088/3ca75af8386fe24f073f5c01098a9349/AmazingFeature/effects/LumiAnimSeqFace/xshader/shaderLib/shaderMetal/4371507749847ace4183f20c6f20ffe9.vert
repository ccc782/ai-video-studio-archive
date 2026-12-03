#pragma clang diagnostic ignored "-Wmissing-prototypes"

#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

struct buffer_t
{
    int u_yFlip;
    float2 u_pivot;
    float2 u_seqTexSize;
    float u_scale;
    float u_angle;
    float4x4 u_MVP;
    int AEPlugin;
    int u_texFlag;
    float2 u_center;
    float2 u_compScale;
};

struct main0_out
{
    float2 fTexCoord [[user(locn0)]];
    float4 gl_Position [[position]];
};

struct main0_in
{
    float2 position [[attribute(0)]];
    float2 texcoord0 [[attribute(1)]];
};

static inline __attribute__((always_inline))
float2x2 _f0(thread const float& _p0)
{
    float _16 = cos(_p0);
    float _19 = sin(_p0);
    return float2x2(float2(_16, _19), float2(-_19, _16));
}

vertex main0_out main0(main0_in in [[stage_in]], constant buffer_t& buffer)
{
    main0_out out = {};
    out.fTexCoord.x = in.texcoord0.x;
    out.fTexCoord.y = in.texcoord0.y;
    if (buffer.u_yFlip == 1)
    {
        out.fTexCoord.y = 1.0 - in.texcoord0.y;
    }
    float2 _79 = float2(fast::max(buffer.u_seqTexSize.x, buffer.u_seqTexSize.y));
    float2 _80 = (((buffer.u_pivot * 2.0) - float2(1.0)) * buffer.u_seqTexSize) / _79;
    float param = buffer.u_angle;
    float4 _t4 = buffer.u_MVP * float4((((in.position - _80) * buffer.u_scale) * _f0(param)) + _80, 0.0, 1.0);
    if ((buffer.AEPlugin == 1) || (buffer.u_texFlag == 1))
    {
        float param_1 = buffer.u_angle;
        _t4 = buffer.u_MVP * float4((((((in.position * buffer.u_seqTexSize) / _79) - _80) * buffer.u_scale) * _f0(param_1)) + _80, 0.0, 1.0);
    }
    float4 _145 = _t4;
    float _149 = _t4.w;
    float3 _151 = _145.xyz / float3(_149);
    _t4.x = _151.x;
    _t4.y = _151.y;
    _t4.z = _151.z;
    _t4.w = 1.0;
    float2 _166 = (buffer.u_center - float2(0.5)) * 2.0;
    float4 _167 = _t4;
    float2 _175 = ((_167.xy - _166) * buffer.u_compScale) + _166;
    _t4.x = _175.x;
    _t4.y = _175.y;
    out.gl_Position = _t4;
    out.gl_Position.z = (out.gl_Position.z + out.gl_Position.w) * 0.5;       // Adjust clip-space for Metal
    return out;
}

