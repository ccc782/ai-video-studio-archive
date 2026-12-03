precision highp float;
precision highp int;

uniform vec2 u_scale;
uniform vec2 u_offset;
uniform mediump sampler2D u_inputTex;
uniform mediump sampler2D u_headTex;
uniform mediump int u_comp;

varying vec2 v_uv;

vec2 _f0(vec2 _p0, vec2 _p1, vec2 _p2)
{
    return ((_p0 - _p2) / _p1) + _p2;
}

float _f1(float _p0, float _p1)
{
    return _p0 + (_p1 * (1.0 - _p0));
}

vec4 _f2(vec4 _p0, vec4 _p1)
{
    float param = _p0.w;
    float param_1 = _p1.w;
    return vec4((_p0.xyz * (1.0 - _p1.w)) + _p1.xyz, _f1(param, param_1));
}

void main()
{
    vec2 param = v_uv;
    vec2 param_1 = u_scale;
    vec2 param_2 = u_offset;
    mediump vec4 _96 = texture2D(u_inputTex, v_uv);
    mediump vec4 _101 = texture2D(u_headTex, _f0(param, param_1, param_2));
    vec4 _t5;
    if (u_comp == 1)
    {
        vec4 param_3 = _96;
        vec4 param_4 = _101;
        _t5 = _f2(param_3, param_4);
    }
    else
    {
        _t5 = _101;
    }
    if (u_comp == 2)
    {
        _t5 = _96;
    }
    gl_FragData[0] = _t5;
}

