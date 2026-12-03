precision highp float;
precision highp int;

uniform mediump int u_enableMatte;
uniform mediump sampler2D u_maskTexture;
uniform mediump int u_matteMode;
uniform mediump int u_layerType;
uniform mediump int u_hasMatte;
uniform float u_layerOpacity;
uniform mediump int u_hasBlend;
uniform mediump int u_hasBaseTexture;
uniform mediump sampler2D u_baseTexure;
uniform mediump int u_hasSourceTexture;
uniform float u_op;
uniform mat4 u_mvMat;
uniform mat4 u_pMat;
uniform mediump sampler2D u_sourceTexture;
uniform float u_alpha;
uniform float u_aplhablend;

varying vec2 uv0;

vec4 _f1(vec3 _p0, vec3 _p1, vec3 _p2, vec3 _p3, vec3 _p4)
{
    vec3 _57 = _p3 - _p2;
    vec3 _61 = _p4 - _p2;
    vec3 _65 = cross(_p1, _61);
    float _70 = dot(_57, _65);
    if (_70 <= 1.0000000116860974230803549289703e-07)
    {
        return vec4(-1.0);
    }
    vec3 _83 = _p0 - _p2;
    float _89 = dot(_83, _65) / _70;
    if ((_89 < 0.0) || (_89 > 1.0))
    {
        return vec4(-1.0);
    }
    vec3 _103 = cross(_83, _57);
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
        return vec4(-1.0);
    }
    return vec4(_89, _109, dot(_61, _103) / _70, 1.0);
}

vec2 _f2(mat4 _p0, mat4 _p1, vec2 _p2)
{
    vec4 _163 = _p1 * vec4((_p2 * 2.0) - vec2(1.0), 0.0, 1.0);
    vec4 _t13 = _163;
    vec3 _180 = normalize((_163.xyz / vec3(_t13.w)) - vec3(0.0));
    vec3 _183 = (_p0 * vec4(10.0, -10.0, 0.0, 1.0)).xyz;
    vec3 _186 = _183 + vec3(9.9999997473787516355514526367188e-06, 0.0, 0.0);
    vec3 _188 = (_p0 * vec4(-10.0, 10.0, 0.0, 1.0)).xyz;
    vec3 _190 = _188 + vec3(0.0, 9.9999997473787516355514526367188e-06, 0.0);
    vec3 param = vec3(0.0);
    vec3 param_1 = _180;
    vec3 _197 = (_p0 * vec4(-10.0, -10.0, 0.0, 1.0)).xyz;
    vec3 param_2 = _197;
    vec3 param_3 = _186;
    vec3 param_4 = _190;
    vec4 _t17 = _f1(param, param_1, param_2, param_3, param_4);
    vec3 _204 = _188 - vec3(9.9999997473787516355514526367188e-06, 0.0, 0.0);
    vec3 _207 = _183 - vec3(0.0, 9.9999997473787516355514526367188e-06, 0.0);
    vec3 param_5 = vec3(0.0);
    vec3 param_6 = _180;
    vec3 param_7 = _204;
    vec3 param_8 = _207;
    vec3 _216 = (_p0 * vec4(10.0, 10.0, 0.0, 1.0)).xyz;
    vec3 param_9 = _216;
    vec4 _t18 = _f1(param_5, param_6, param_7, param_8, param_9);
    vec3 param_10 = vec3(0.0);
    vec3 param_11 = _180;
    vec3 param_12 = _197;
    vec3 param_13 = _190;
    vec3 param_14 = _186;
    vec4 _t19 = _f1(param_10, param_11, param_12, param_13, param_14);
    vec3 param_15 = vec3(0.0);
    vec3 param_16 = _180;
    vec3 param_17 = _204;
    vec3 param_18 = _216;
    vec3 param_19 = _207;
    vec4 _t20 = _f1(param_15, param_16, param_17, param_18, param_19);
    vec2 _390 = (((((((vec2(-4.5) * ((1.0 - _t17.x) - _t17.y)) + (vec2(5.5, -4.5) * _t17.x)) + (vec2(-4.5, 5.5) * _t17.y)) * step(0.0, _t17.w)) + ((((vec2(-4.5, 5.5) * ((1.0 - _t18.x) - _t18.y)) + (vec2(5.5, -4.5) * _t18.x)) + (vec2(5.5) * _t18.y)) * (step(_t17.w, 0.0) * step(0.0, _t18.w)))) + ((((vec2(-4.5) * ((1.0 - _t19.x) - _t19.y)) + (vec2(-4.5, 5.5) * _t19.x)) + (vec2(5.5, -4.5) * _t19.y)) * ((step(_t17.w, 0.0) * step(_t18.w, 0.0)) * step(0.0, _t19.w)))) + ((((vec2(-4.5, 5.5) * ((1.0 - _t20.x) - _t20.y)) + (vec2(5.5) * _t20.x)) + (vec2(5.5, -4.5) * _t20.y)) * (((step(_t17.w, 0.0) * step(_t18.w, 0.0)) * step(_t19.w, 0.0)) * step(0.0, _t20.w)))) + (vec2(-10000.0) * (((step(_t17.w, 0.0) * step(_t18.w, 0.0)) * step(_t19.w, 0.0)) * step(_t20.w, 0.0)));
    return _390;
}

float _f3(vec2 _p0)
{
    vec2 _t26 = step(vec2(0.0), _p0) * step(_p0, vec2(1.0));
    return _t26.x * _t26.y;
}

float _f0(vec3 _p0)
{
    return dot(_p0, vec3(0.2989999949932098388671875, 0.58700001239776611328125, 0.114000000059604644775390625));
}

vec4 _f4(vec4 _p0)
{
    vec4 _t27 = vec4(0.0);
    if (u_enableMatte == 1)
    {
        _t27 = texture2D(u_maskTexture, uv0);
    }
    float _t28 = _t27.w;
    if (u_matteMode == 1)
    {
        vec3 param = _t27.xyz;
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
                vec3 param_1 = _t27.xyz;
                _t28 = 1.0 - _f0(param_1);
            }
        }
    }
    return _p0 * _t28;
}

vec4 _f5(inout vec4 _p0, inout vec4 _p1)
{
    float _466 = _p0.w;
    vec4 _468 = _p0;
    vec3 _471 = _468.xyz / vec3(max(_466, 9.9999997473787516355514526367188e-06));
    _p0.x = _471.x;
    _p0.y = _471.y;
    _p0.z = _471.z;
    float _480 = _p1.w;
    vec4 _482 = _p1;
    vec3 _485 = _482.xyz / vec3(max(_480, 9.9999997473787516355514526367188e-06));
    _p1.x = _485.x;
    _p1.y = _485.y;
    _p1.z = _485.z;
    vec4 _t29 = _p1;
    _t29.x = _p0.xyz.x;
    _t29.y = _p0.xyz.y;
    _t29.z = _p0.xyz.z;
    vec4 _t30 = vec4(0.0);
    if (u_layerType == 1)
    {
        float _t31 = 1.0;
        if (u_hasMatte == 1)
        {
            vec4 param = vec4(1.0);
            _t31 = _f4(param).w;
        }
        vec4 _533 = mix(_p1, vec4(_t29.xyz, _p0.w), vec4(u_layerOpacity * _t31));
        _t30 = _533;
        float _535 = _t30.w;
        vec3 _538 = _533.xyz * _535;
        _t30.x = _538.x;
        _t30.y = _538.y;
        _t30.z = _538.z;
    }
    else
    {
        vec3 _573 = (((_p1.xyz * _p1.w) * (1.0 - _p0.w)) + ((_p0.xyz * _p0.w) * (1.0 - _p1.w))) + (_t29.xyz * (_p0.w * _p1.w));
        _t30.x = _573.x;
        _t30.y = _573.y;
        _t30.z = _573.z;
        _t30.w = _p0.w + (_p1.w * (1.0 - _p0.w));
    }
    return _t30;
}

void main()
{
    vec4 _t32 = vec4(0.0, 0.0, 0.0, 1.0);
    if (u_hasBlend == 1)
    {
        if (u_hasBaseTexture == 1)
        {
            _t32 = texture2D(u_baseTexure, uv0);
        }
        if (u_hasSourceTexture == 0)
        {
            gl_FragData[0] = _t32;
            return;
        }
    }
    vec4 _t33 = vec4(0.0, 0.0, 0.0, 1.0);
    float _t34 = 0.0;
    if (u_op > 0.5)
    {
        _t34 = u_op;
    }
    mat4 param = u_mvMat;
    mat4 param_1 = u_pMat;
    vec2 param_2 = uv0;
    vec2 _638 = _f2(param, param_1, param_2);
    vec2 _t35 = _638;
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
    vec2 param_3 = _638;
    vec4 _675 = (texture2D(u_sourceTexture, _638) * u_alpha) * _f3(param_3);
    _t33 = _675;
    vec4 _t36 = _675;
    vec4 param_4 = _675;
    vec4 param_5 = _t32;
    vec4 _682 = _f5(param_4, param_5);
    _t33 = _682;
    if (u_aplhablend >= 0.5)
    {
        vec4 _688 = _t36;
        vec4 _692 = mix(_688, _t32, vec4(_t34));
        _t36 = _692;
        _t33 = _692;
    }
    gl_FragData[0] = vec4(_t33);
}

