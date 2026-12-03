precision highp float;
precision highp int;

uniform vec2 u_offsetUV;
uniform vec4 u_ScreenParams;
uniform float u_rotateUV;
uniform vec2 u_scaleUV;
uniform mediump sampler2D u_inputTexture;

varying vec2 v_uv;

void main()
{
    vec2 _t0 = v_uv - u_offsetUV;
    _t0.y *= (u_ScreenParams.y / u_ScreenParams.x);
    float _38 = sin(u_rotateUV);
    float _41 = cos(u_rotateUV);
    _t0 = mat2(vec2(_41, _38), vec2(-_38, _41)) * _t0;
    _t0.y *= (u_ScreenParams.x / u_ScreenParams.y);
    vec2 _69 = _t0;
    vec2 _73 = (_69 / u_scaleUV) + u_offsetUV;
    _t0 = _73;
    gl_FragData[0] = texture2D(u_inputTexture, _73);
}

