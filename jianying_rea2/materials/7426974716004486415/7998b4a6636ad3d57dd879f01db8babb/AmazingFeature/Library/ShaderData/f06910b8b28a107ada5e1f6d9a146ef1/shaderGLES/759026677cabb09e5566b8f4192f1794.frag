precision lowp float;
varying highp vec2 uv0;
varying vec4 ucolor;

uniform float _alpha;
uniform highp vec4 _Atlas_InnerTex_ST;
uniform sampler2D _MainTex;

vec4 getcolor(vec2 uv, vec4 _Atlas_InnerTex_ST, sampler2D _MainTex )
{
    vec4 color;

    if (uv.x < _Atlas_InnerTex_ST.z || uv.x > _Atlas_InnerTex_ST.z + _Atlas_InnerTex_ST.x)
        color = vec4(0.0, 0.0, 0.0, 0.0);
    else if (uv.y < _Atlas_InnerTex_ST.w || uv.y > _Atlas_InnerTex_ST.w + _Atlas_InnerTex_ST.y)
        color = vec4(0.0, 0.0, 0.0, 0.0);
    else
        color = texture2D(_MainTex, uv)*ucolor*min(_alpha, 1.0);
    return color;
}

void main(void)
{
    gl_FragColor = getcolor(uv0, _Atlas_InnerTex_ST, _MainTex);
}
// DO_NOT_PATCH_ME
