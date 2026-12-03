precision highp float;
precision highp int;

uniform mediump sampler2D u_headTex;
uniform mediump int u_outputType;
uniform mediump sampler2D u_inputTex;

varying vec2 v_uv;

void main()
{
    mediump vec4 _19 = texture2D(u_headTex, v_uv);
    vec4 _t1;
    if (u_outputType == 0)
    {
        _t1 = texture2D(u_inputTex, v_uv) * _19;
    }
    else
    {
        _t1 = texture2D(u_inputTex, v_uv);
    }
    gl_FragData[0] = _t1;
}

