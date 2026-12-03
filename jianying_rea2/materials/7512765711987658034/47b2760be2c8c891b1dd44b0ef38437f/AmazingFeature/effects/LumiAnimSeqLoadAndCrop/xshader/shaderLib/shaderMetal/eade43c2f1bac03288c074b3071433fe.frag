#pragma clang diagnostic ignored "-Wmissing-prototypes"

#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

// Implementation of the GLSL mod() function, which is slightly different than Metal fmod()
template<typename Tx, typename Ty>
inline Tx mod(Tx x, Ty y)
{
    return x - y * floor(x / y);
}

struct buffer_t
{
    int u_yFlip;
    int u_convertAlpha;
    float4 u_ScreenParams;
    float2 u_scale;
    float u_rotation;
    float2 u_position;
    float2 u_pivot;
    float2 u_seqTexSize;
    float u_opacity;
};

struct main0_out
{
    float4 o_fragColor [[color(0)]];
};

struct main0_in
{
    float2 uv0 [[user(locn0)]];
};

static inline __attribute__((always_inline))
float2 _f2(thread float2& _p0, thread const float& _p1, thread const float2& _p2, thread const float2& _p3, thread const float2& _p4, constant float4& u_ScreenParams)
{
    _p0 -= _p2;
    _p0 -= float2(0.5);
    _p0.y *= (u_ScreenParams.y / u_ScreenParams.x);
    float _135 = sin(_p1);
    float _138 = cos(_p1);
    _p0 = float2x2(float2(_138, _135), float2(-_135, _138)) * _p0;
    _p0.y *= (u_ScreenParams.x / u_ScreenParams.y);
    _p0 /= _p4;
    _p0 += float2(0.5);
    _p0 += _p3;
    return _p0;
}

static inline __attribute__((always_inline))
float2 _f1(thread const float2& _p0)
{
    return abs(mod(_p0 - float2(1.0), float2(2.0)) - float2(1.0));
}

static inline __attribute__((always_inline))
float4 _f0(thread float2& _p0, constant int& u_yFlip, constant int& u_convertAlpha, texture2d<float> u_seqTexture, sampler u_seqTextureSmplr)
{
    if (u_yFlip == 1)
    {
        _p0 = float2(_p0.x, 1.0 - _p0.y);
    }
    if (u_convertAlpha == 0)
    {
        return u_seqTexture.sample(u_seqTextureSmplr, _p0);
    }
    float4 _t2;
    _t2.w = u_seqTexture.sample(u_seqTextureSmplr, float2(_p0.x * 0.5, _p0.y)).x;
    float _92 = _t2.w;
    float3 _93 = u_seqTexture.sample(u_seqTextureSmplr, float2((_p0.x * 0.5) + 0.5, _p0.y)).xyz * _92;
    _t2.x = _93.x;
    _t2.y = _93.y;
    _t2.z = _93.z;
    return _t2;
}

fragment main0_out main0(main0_in in [[stage_in]], constant buffer_t& buffer, texture2d<float> u_seqTexture [[texture(0)]], sampler u_seqTextureSmplr [[sampler(0)]])
{
    main0_out out = {};
    bool _181 = abs(buffer.u_scale.x) < 9.9999997473787516355514526367188e-05;
    bool _189;
    if (!_181)
    {
        _189 = abs(buffer.u_scale.y) < 9.9999997473787516355514526367188e-05;
    }
    else
    {
        _189 = _181;
    }
    if (_189)
    {
        out.o_fragColor = float4(0.0);
        return out;
    }
    float2 param = in.uv0;
    float param_1 = buffer.u_rotation;
    float2 param_2 = buffer.u_position;
    float2 param_3 = buffer.u_pivot;
    float2 param_4 = buffer.u_scale;
    float2 _212 = _f2(param, param_1, param_2, param_3, param_4, buffer.u_ScreenParams);
    float2 _t6 = _212;
    float _219 = buffer.u_seqTexSize.x / buffer.u_seqTexSize.y;
    float _225 = buffer.u_ScreenParams.x / buffer.u_ScreenParams.y;
    float2 _t9 = _212;
    if (_219 > _225)
    {
        _t9.y = _t6.y;
        _t9.x = ((_t6.x - 0.5) * (_225 / _219)) + 0.5;
    }
    else
    {
        _t9.x = _t6.x;
        _t9.y = ((_t6.y - 0.5) * (_219 / _225)) + 0.5;
    }
    float2 param_5 = _t9;
    float2 _264 = _f1(param_5);
    _t9 = _264;
    float2 param_6 = _264;
    float4 _268 = _f0(param_6, buffer.u_yFlip, buffer.u_convertAlpha, u_seqTexture, u_seqTextureSmplr);
    out.o_fragColor = _268 * buffer.u_opacity;
    return out;
}

