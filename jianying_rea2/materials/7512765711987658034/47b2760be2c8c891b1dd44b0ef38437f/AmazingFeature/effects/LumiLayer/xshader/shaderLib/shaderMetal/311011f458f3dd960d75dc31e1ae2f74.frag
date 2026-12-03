#pragma clang diagnostic ignored "-Wmissing-prototypes"

#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

struct buffer_t
{
    int u_enableMatte;
    int u_matteMode;
    int u_layerType;
    int u_hasMatte;
    float u_layerOpacity;
    int u_hasBlend;
    int u_hasBaseTexture;
    int u_hasSourceTexture;
    float u_op;
    float4x4 u_mvMat;
    float4x4 u_pMat;
    float u_alpha;
    float u_aplhablend;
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
float4 _f1(thread const float3& _p0, thread const float3& _p1, thread const float3& _p2, thread const float3& _p3, thread const float3& _p4)
{
    float3 _57 = _p3 - _p2;
    float3 _61 = _p4 - _p2;
    float3 _65 = cross(_p1, _61);
    float _70 = dot(_57, _65);
    if (_70 <= 1.0000000116860974230803549289703e-07)
    {
        return float4(-1.0);
    }
    float3 _83 = _p0 - _p2;
    float _89 = dot(_83, _65) / _70;
    if ((_89 < 0.0) || (_89 > 1.0))
    {
        return float4(-1.0);
    }
    float3 _103 = cross(_83, _57);
    float _109 = dot(_p1, _103) / _70;
    bool _111 = _109 < 0.0;
    bool _119;
    if (!_111)
    {
        _119 = (_89 + _109) > 1.0;
    }
    else
    {
        _119 = _111;
    }
    if (_119)
    {
        return float4(-1.0);
    }
    return float4(_89, _109, dot(_61, _103) / _70, 1.0);
}

static inline __attribute__((always_inline))
float2 _f2(thread const float4x4& _p0, thread const float4x4& _p1, thread const float2& _p2)
{
    float4 _163 = _p1 * float4((_p2 * 2.0) - float2(1.0), 0.0, 1.0);
    float4 _t13 = _163;
    float3 _180 = fast::normalize((_163.xyz / float3(_t13.w)) - float3(0.0));
    float3 _183 = (_p0 * float4(10.0, -10.0, 0.0, 1.0)).xyz;
    float3 _186 = _183 + float3(9.9999997473787516355514526367188e-06, 0.0, 0.0);
    float3 _188 = (_p0 * float4(-10.0, 10.0, 0.0, 1.0)).xyz;
    float3 _190 = _188 + float3(0.0, 9.9999997473787516355514526367188e-06, 0.0);
    float3 param = float3(0.0);
    float3 param_1 = _180;
    float3 _197 = (_p0 * float4(-10.0, -10.0, 0.0, 1.0)).xyz;
    float3 param_2 = _197;
    float3 param_3 = _186;
    float3 param_4 = _190;
    float4 _t17 = _f1(param, param_1, param_2, param_3, param_4);
    float3 _204 = _188 - float3(9.9999997473787516355514526367188e-06, 0.0, 0.0);
    float3 _207 = _183 - float3(0.0, 9.9999997473787516355514526367188e-06, 0.0);
    float3 param_5 = float3(0.0);
    float3 param_6 = _180;
    float3 param_7 = _204;
    float3 param_8 = _207;
    float3 _216 = (_p0 * float4(10.0, 10.0, 0.0, 1.0)).xyz;
    float3 param_9 = _216;
    float4 _t18 = _f1(param_5, param_6, param_7, param_8, param_9);
    float3 param_10 = float3(0.0);
    float3 param_11 = _180;
    float3 param_12 = _197;
    float3 param_13 = _190;
    float3 param_14 = _186;
    float4 _t19 = _f1(param_10, param_11, param_12, param_13, param_14);
    float3 param_15 = float3(0.0);
    float3 param_16 = _180;
    float3 param_17 = _204;
    float3 param_18 = _216;
    float3 param_19 = _207;
    float4 _t20 = _f1(param_15, param_16, param_17, param_18, param_19);
    float2 _390 = (((((((float2(-4.5) * ((1.0 - _t17.x) - _t17.y)) + (float2(5.5, -4.5) * _t17.x)) + (float2(-4.5, 5.5) * _t17.y)) * step(0.0, _t17.w)) + ((((float2(-4.5, 5.5) * ((1.0 - _t18.x) - _t18.y)) + (float2(5.5, -4.5) * _t18.x)) + (float2(5.5) * _t18.y)) * (step(_t17.w, 0.0) * step(0.0, _t18.w)))) + ((((float2(-4.5) * ((1.0 - _t19.x) - _t19.y)) + (float2(-4.5, 5.5) * _t19.x)) + (float2(5.5, -4.5) * _t19.y)) * ((step(_t17.w, 0.0) * step(_t18.w, 0.0)) * step(0.0, _t19.w)))) + ((((float2(-4.5, 5.5) * ((1.0 - _t20.x) - _t20.y)) + (float2(5.5) * _t20.x)) + (float2(5.5, -4.5) * _t20.y)) * (((step(_t17.w, 0.0) * step(_t18.w, 0.0)) * step(_t19.w, 0.0)) * step(0.0, _t20.w)))) + (float2(-10000.0) * (((step(_t17.w, 0.0) * step(_t18.w, 0.0)) * step(_t19.w, 0.0)) * step(_t20.w, 0.0)));
    return _390;
}

static inline __attribute__((always_inline))
float _f3(thread const float2& _p0)
{
    float2 _t26 = step(float2(0.0), _p0) * step(_p0, float2(1.0));
    return _t26.x * _t26.y;
}

static inline __attribute__((always_inline))
float _f0(thread const float3& _p0)
{
    return dot(_p0, float3(0.2989999949932098388671875, 0.58700001239776611328125, 0.114000000059604644775390625));
}

static inline __attribute__((always_inline))
float4 _f4(thread const float4& _p0, constant int& u_enableMatte, texture2d<float> u_maskTexture, sampler u_maskTextureSmplr, thread float2& uv0, constant int& u_matteMode)
{
    float4 _t27 = float4(0.0);
    if (u_enableMatte == 1)
    {
        _t27 = u_maskTexture.sample(u_maskTextureSmplr, uv0);
    }
    float _t28 = _t27.w;
    if (u_matteMode == 1)
    {
        float3 param = _t27.xyz;
        _t28 = _f0(param);
    }
    else
    {
        if (u_matteMode == 2)
        {
            _t28 = 1.0 - _t27.w;
        }
        else
        {
            if (u_matteMode == 3)
            {
                float3 param_1 = _t27.xyz;
                _t28 = 1.0 - _f0(param_1);
            }
        }
    }
    return _p0 * _t28;
}

static inline __attribute__((always_inline))
float4 _f5(thread float4& _p0, thread float4& _p1, constant int& u_enableMatte, texture2d<float> u_maskTexture, sampler u_maskTextureSmplr, thread float2& uv0, constant int& u_matteMode, constant int& u_layerType, constant int& u_hasMatte, constant float& u_layerOpacity)
{
    float _466 = _p0.w;
    float4 _468 = _p0;
    float3 _471 = _468.xyz / float3(fast::max(_466, 9.9999997473787516355514526367188e-06));
    _p0.x = _471.x;
    _p0.y = _471.y;
    _p0.z = _471.z;
    float _480 = _p1.w;
    float4 _482 = _p1;
    float3 _485 = _482.xyz / float3(fast::max(_480, 9.9999997473787516355514526367188e-06));
    _p1.x = _485.x;
    _p1.y = _485.y;
    _p1.z = _485.z;
    float4 _t29 = _p1;
    _t29.x = _p0.xyz.x;
    _t29.y = _p0.xyz.y;
    _t29.z = _p0.xyz.z;
    float4 _t30 = float4(0.0);
    if (u_layerType == 1)
    {
        float _t31 = 1.0;
        if (u_hasMatte == 1)
        {
            float4 param = float4(1.0);
            _t31 = _f4(param, u_enableMatte, u_maskTexture, u_maskTextureSmplr, uv0, u_matteMode).w;
        }
        float4 _533 = mix(_p1, float4(_t29.xyz, _p0.w), float4(u_layerOpacity * _t31));
        _t30 = _533;
        float _535 = _t30.w;
        float3 _538 = _533.xyz * _535;
        _t30.x = _538.x;
        _t30.y = _538.y;
        _t30.z = _538.z;
    }
    else
    {
        float3 _573 = (((_p1.xyz * _p1.w) * (1.0 - _p0.w)) + ((_p0.xyz * _p0.w) * (1.0 - _p1.w))) + (_t29.xyz * (_p0.w * _p1.w));
        _t30.x = _573.x;
        _t30.y = _573.y;
        _t30.z = _573.z;
        _t30.w = _p0.w + (_p1.w * (1.0 - _p0.w));
    }
    return _t30;
}

fragment main0_out main0(main0_in in [[stage_in]], constant buffer_t& buffer, texture2d<float> u_maskTexture [[texture(0)]], texture2d<float> u_baseTexure [[texture(1)]], texture2d<float> u_sourceTexture [[texture(2)]], sampler u_maskTextureSmplr [[sampler(0)]], sampler u_baseTexureSmplr [[sampler(1)]], sampler u_sourceTextureSmplr [[sampler(2)]])
{
    main0_out out = {};
    float4 _t32 = float4(0.0, 0.0, 0.0, 1.0);
    if (buffer.u_hasBlend == 1)
    {
        if (buffer.u_hasBaseTexture == 1)
        {
            _t32 = u_baseTexure.sample(u_baseTexureSmplr, in.uv0);
        }
        if (buffer.u_hasSourceTexture == 0)
        {
            out.o_fragColor = _t32;
            return out;
        }
    }
    float4 _t33 = float4(0.0, 0.0, 0.0, 1.0);
    float _t34 = 0.0;
    if (buffer.u_op > 0.5)
    {
        _t34 = buffer.u_op;
    }
    float4x4 param = buffer.u_mvMat;
    float4x4 param_1 = buffer.u_pMat;
    float2 param_2 = in.uv0;
    float2 _638 = _f2(param, param_1, param_2);
    float2 _t35 = _638;
    bool _641 = _t35.x < 0.0;
    bool _648;
    if (!_641)
    {
        _648 = _t35.y < 0.0;
    }
    else
    {
        _648 = _641;
    }
    bool _655;
    if (!_648)
    {
        _655 = _t35.x > 1.0;
    }
    else
    {
        _655 = _648;
    }
    bool _662;
    if (!_655)
    {
        _662 = _t35.y > 1.0;
    }
    else
    {
        _662 = _655;
    }
    if (_662)
    {
        _t34 = 1.0;
    }
    float2 param_3 = _638;
    float4 _675 = (u_sourceTexture.sample(u_sourceTextureSmplr, _638) * buffer.u_alpha) * _f3(param_3);
    _t33 = _675;
    float4 _t36 = _675;
    float4 param_4 = _675;
    float4 param_5 = _t32;
    float4 _682 = _f5(param_4, param_5, buffer.u_enableMatte, u_maskTexture, u_maskTextureSmplr, in.uv0, buffer.u_matteMode, buffer.u_layerType, buffer.u_hasMatte, buffer.u_layerOpacity);
    _t33 = _682;
    if (buffer.u_aplhablend >= 0.5)
    {
        float4 _688 = _t36;
        float4 _692 = mix(_688, _t32, float4(_t34));
        _t36 = _692;
        _t33 = _692;
    }
    out.o_fragColor = float4(_t33);
    return out;
}

