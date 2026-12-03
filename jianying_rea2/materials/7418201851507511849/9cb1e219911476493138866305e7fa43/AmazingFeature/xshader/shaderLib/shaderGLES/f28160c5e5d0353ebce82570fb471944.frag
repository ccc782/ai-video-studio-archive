precision highp float;
precision highp int;

uniform mediump sampler2D u_base;
uniform mediump sampler2D u_src0;
uniform float u_opacity0;

varying vec2 v_uv;

vec3 _f1(vec3 _p0, float _p1)
{
    return _p0 / vec3(_p1 + 9.9999997473787516355514526367188e-05);
}

vec3 _f0(vec3 _p0, vec3 _p1)
{
    return min(_p1 + _p0, vec3(1.0));
}

vec4 _f2(vec4 _p0, vec4 _p1)
{
    vec3 param = _p0.xyz;
    float param_1 = _p0.w;
    vec3 param_2 = _f1(param, param_1);
    vec3 param_3 = _p1.xyz;
    return vec4(_f0(param_2, param_3), 1.0) * _p0.w;
}

void main()
{
    vec4 param = texture2D(u_base, v_uv);
    vec4 param_1 = texture2D(u_src0, v_uv) * u_opacity0;
    gl_FragData[0] = _f2(param, param_1);
}

