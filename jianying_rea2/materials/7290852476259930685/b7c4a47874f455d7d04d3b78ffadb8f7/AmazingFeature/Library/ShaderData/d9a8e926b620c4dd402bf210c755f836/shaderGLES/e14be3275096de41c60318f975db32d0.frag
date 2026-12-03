precision highp float;
varying highp vec2 uv0;
uniform sampler2D curTex;
uniform sampler2D lastTex;

uniform float attenuation;
uniform vec4 u_ScreenParams;

void main()
{
    vec2 uv1 = uv0;
    vec4 curcol = texture2D(curTex, uv1);
    vec4 lastcol = texture2D(lastTex, uv1);


    vec4 res = mix(lastcol, curcol, 0.5);
    res = curcol;
    gl_FragColor = res;
}