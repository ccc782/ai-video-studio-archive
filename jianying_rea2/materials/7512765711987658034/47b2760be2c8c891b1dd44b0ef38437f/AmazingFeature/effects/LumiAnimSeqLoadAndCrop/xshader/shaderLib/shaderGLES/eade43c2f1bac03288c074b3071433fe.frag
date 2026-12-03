precision highp float;
precision highp int;

uniform mediump int u_yFlip;
uniform mediump int u_convertAlpha;
uniform mediump sampler2D u_seqTexture;
uniform vec4 u_ScreenParams;
uniform vec2 u_scale;
uniform float u_rotation;
uniform vec2 u_position;
uniform vec2 u_pivot;
uniform vec2 u_seqTexSize;
uniform float u_opacity;

varying vec2 uv0;

vec2 _f2(inout vec2 _p0, float _p1, vec2 _p2, vec2 _p3, vec2 _p4)
{
    _p0 -= _p2;
    _p0 -= vec2(0.5);
    _p0.y *= (u_ScreenParams.y / u_ScreenParams.x);
    float _135 = sin(_p1);
    float _138 = cos(_p1);
    _p0 = mat2(vec2(_138, _135), vec2(-_135, _138)) * _p0;
    _p0.y *= (u_ScreenParams.x / u_ScreenParams.y);
    _p0 /= _p4;
    _p0 += vec2(0.5);
    _p0 += _p3;
    return _p0;
}

vec2 _f1(vec2 _p0)
{
    return abs(mod(_p0 - vec2(1.0), vec2(2.0)) - vec2(1.0));
}

vec4 _f0(inout vec2 _p0)
{
    if (u_yFlip == 1)
    {
        _p0 = vec2(_p0.x, 1.0 - _p0.y);
    }
    if (u_convertAlpha == 0)
    {
        return texture2D(u_seqTexture, _p0);
    }
    vec4 _t2;
    _t2.w = texture2D(u_seqTexture, vec2(_p0.x * 0.5, _p0.y)).x;
    float _92 = _t2.w;
    vec3 _93 = texture2D(u_seqTexture, vec2((_p0.x * 0.5) + 0.5, _p0.y)).xyz * _92;
    _t2.x = _93.x;
    _t2.y = _93.y;
    _t2.z = _93.z;
    return _t2;
}

void main()
{
    bool _181 = abs(u_scale.x) < 9.9999997473787516355514526367188e-05;
    bool _189;
    if (!_181)
    {
        _189 = abs(u_scale.y) < 9.9999997473787516355514526367188e-05;
    }
    else
    {
        _189 = _181;
    }
    if (_189)
    {
        gl_FragData[0] = vec4(0.0);
        return;
    }
    vec2 param = uv0;
    float param_1 = u_rotation;
    vec2 param_2 = u_position;
    vec2 param_3 = u_pivot;
    vec2 param_4 = u_scale;
    vec2 _212 = _f2(param, param_1, param_2, param_3, param_4);
    vec2 _t6 = _212;
    float _219 = u_seqTexSize.x / u_seqTexSize.y;
    float _225 = u_ScreenParams.x / u_ScreenParams.y;
    vec2 _t9 = _212;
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
    vec2 param_5 = _t9;
    vec2 _264 = _f1(param_5);
    _t9 = _264;
    vec2 param_6 = _264;
    vec4 _268 = _f0(param_6);
    gl_FragData[0] = _268 * u_opacity;
}

