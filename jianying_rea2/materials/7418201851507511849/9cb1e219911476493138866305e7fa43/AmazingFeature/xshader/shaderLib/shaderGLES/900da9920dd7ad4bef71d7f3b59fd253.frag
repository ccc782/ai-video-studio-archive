precision highp float;
precision highp int;

uniform vec2 u_screen_size;
uniform vec2 u_sprite_size;
uniform vec3 u_matrices0[243];
uniform mediump sampler2D u_sprite0;
uniform float u_opacity1[81];
uniform vec3 u_matrices1[243];
uniform mediump sampler2D u_sprite1;

varying vec2 v_uv;

vec4 _f0(mediump sampler2D _p0, inout vec2 _p1)
{
    _p1 = mod(_p1, vec2(2.0));
    _p1 = mix(_p1, vec2(2.0) - _p1, step(vec2(1.0), _p1));
    return texture2D(_p0, fract(_p1));
}

float _f1(vec4 _p0)
{
    return dot(_p0.xyz, vec3(0.2989999949932098388671875, 0.58700001239776611328125, 0.114000000059604644775390625));
}

void main()
{
    vec3 _65 = vec3(v_uv * u_screen_size, 1.0);
    vec2 _70 = vec2(1.0) / u_sprite_size;
    vec4 _t2 = vec4(0.0);
    float _t3 = 0.0;
    for (mediump int _t4 = 0; _t4 < 80; _t4++)
    {
        mediump int _99 = _t4 * 3;
        vec2 param = (mat3(u_matrices0[_99], u_matrices0[_99 + 1], u_matrices0[_99 + 2]) * _65).xy * _70;
        vec4 _140 = _f0(u_sprite0, param);
        vec4 _149 = _140 * u_opacity1[_t4];
        vec4 param_1 = _149;
        float _153 = _f1(param_1);
        mediump int _157 = _t4 * 3;
        vec2 param_2 = (mat3(u_matrices1[_157], u_matrices1[_157 + 1], u_matrices1[_157 + 2]) * _65).xy * _70;
        vec4 _195 = _f0(u_sprite1, param_2);
        vec4 _200 = _195 * (1.0 - u_opacity1[_t4]);
        vec4 param_3 = _200;
        float _204 = _f1(param_3);
        float _208 = max(_153, _204);
        _t2 = mix(_t2, mix(_149, _200, vec4(step(_153, _204))), vec4(step(_t3, _208)));
        _t3 = max(_208, _t3);
    }
    gl_FragData[0] = _t2;
}

