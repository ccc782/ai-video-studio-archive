precision highp float;
precision highp int;

uniform mediump sampler2D u_seqTexture;
uniform mediump int u_convertAlpha;
uniform float u_opacity;

varying vec2 fTexCoord;

void main()
{
    vec4 _t0 = texture2D(u_seqTexture, fTexCoord);
    if (u_convertAlpha == 1)
    {
        float _36 = fTexCoord.x * 0.5;
        mediump vec3 _44 = texture2D(u_seqTexture, vec2(0.5 + _36, fTexCoord.y)).xyz;
        _t0.x = _44.x;
        _t0.y = _44.y;
        _t0.z = _44.z;
        _t0.w = texture2D(u_seqTexture, vec2(_36, fTexCoord.y)).x;
    }
    _t0.w *= u_opacity;
    gl_FragData[0] = _t0;
}

