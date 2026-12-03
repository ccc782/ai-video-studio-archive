precision highp float;
precision highp int;

uniform mediump sampler2D u_mask;
uniform float u_threshold;
uniform float u_smoothness;
uniform float u_feather;
uniform vec4 u_ScreenParams;

varying vec2 v_uv;

void main()
{
    float _t0 = texture2D(u_mask, v_uv).x;
    if (any(notEqual(clamp(v_uv, vec2(0.0), vec2(1.0)), v_uv)))
    {
        _t0 = 0.0;
    }
    _t0 = smoothstep(u_threshold - u_smoothness, u_threshold + u_smoothness, _t0);
    if (u_feather > 0.0)
    {
        vec2 _59 = vec2(1.0) / u_ScreenParams.xy;
        float _t2 = 0.0;
        for (mediump int _t3 = -1; _t3 <= 1; _t3++)
        {
            for (mediump int _t4 = -1; _t4 <= 1; _t4++)
            {
                _t2 += texture2D(u_mask, v_uv + ((vec2(float(_t3), float(_t4)) * _59) * u_feather)).x;
            }
        }
        float _104 = _t2;
        float _105 = _104 / 9.0;
        _t2 = _105;
        _t0 = mix(_t0, _105, u_feather);
    }
    gl_FragData[0] = vec4(1.0) * _t0;
}

