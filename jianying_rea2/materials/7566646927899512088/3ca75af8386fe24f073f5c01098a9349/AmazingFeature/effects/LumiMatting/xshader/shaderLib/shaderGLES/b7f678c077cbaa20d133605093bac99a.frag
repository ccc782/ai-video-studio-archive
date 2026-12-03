precision highp float;
precision highp int;

uniform mediump int u_hasBgMask;
uniform mediump sampler2D u_mask;
uniform mediump float u_threshold;
uniform mediump float u_feather;
uniform mediump vec4 u_ScreenParams;
uniform mediump sampler2D u_contour;
uniform mediump int u_outputType;
uniform mediump int u_maskAlpha;
uniform mediump vec3 u_maskColor;
uniform mediump sampler2D u_albedo;

varying vec2 v_uv;

void main()
{
    vec2 _22 = vec2(v_uv.x, 1.0 - v_uv.y);
    mediump float _32;
    if (u_hasBgMask == 1)
    {
        _32 = texture2D(u_mask, _22).x;
    }
    else
    {
        _32 = 0.0;
    }
    mediump float _t1 = _32;
    if (u_hasBgMask == 0)
    {
        discard;
    }
    mediump float _63 = abs(u_feather);
    mediump vec2 _71 = vec2(10.0) / u_ScreenParams.xy;
    mediump float _188 = u_feather * 0.4799999892711639404296875;
    mediump float _194 = (u_threshold - 0.5) * 0.800000011920928955078125;
    _t1 = smoothstep(clamp((0.4900000095367431640625 - _188) + _194, 0.00999999977648258209228515625, 0.980000019073486328125), clamp((0.5 + _188) + _194, 0.010999999940395355224609375, 0.9900000095367431640625), (((((((((0.0 + texture2D(u_mask, _22 + ((vec2(-1.0) * _71) * _63)).x) + texture2D(u_mask, _22 + ((vec2(0.0, -1.0) * _71) * _63)).x) + texture2D(u_mask, _22 + ((vec2(1.0, -1.0) * _71) * _63)).x) + texture2D(u_mask, _22 + ((vec2(-1.0, 0.0) * _71) * _63)).x) + texture2D(u_mask, _22 + ((vec2(0.0) * _71) * _63)).x) + texture2D(u_mask, _22 + ((vec2(1.0, 0.0) * _71) * _63)).x) + texture2D(u_mask, _22 + ((vec2(-1.0, 1.0) * _71) * _63)).x) + texture2D(u_mask, _22 + ((vec2(0.0, 1.0) * _71) * _63)).x) + texture2D(u_mask, _22 + ((vec2(1.0) * _71) * _63)).x) / 9.0);
    mediump vec4 _214 = texture2D(u_contour, v_uv);
    mediump float _215 = _214.x;
    mediump vec4 _t6 = vec4(1.0);
    if (u_outputType == 0)
    {
        if (u_maskAlpha == 1)
        {
            _t6 = vec4(u_maskColor, 1.0) * _t1;
        }
        else
        {
            _t6 = vec4(u_maskColor * _t1, 1.0);
        }
    }
    else
    {
        if (u_outputType == 1)
        {
            _t6 = texture2D(u_albedo, v_uv) * _t1;
        }
        else
        {
            if (u_outputType == 2)
            {
                if (u_maskAlpha == 1)
                {
                    _t6 = vec4(u_maskColor, 1.0) * _215;
                }
                else
                {
                    _t6 = vec4(u_maskColor * _215, 1.0);
                }
            }
        }
    }
    gl_FragData[0] = _t6;
}

