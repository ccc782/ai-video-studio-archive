attribute vec4 position;
attribute vec2 texcoord0;
attribute vec4 color;
varying vec2 uv0;
varying vec4 ucolor;
uniform mat4 u_MVP;
uniform int _Atlas_Rotated;
uniform vec4 _MainTex_ST;

vec2 getuv(int _Atlas_Rotated, vec4 _MainTex_ST)
{
    vec2 uv;
    if (_Atlas_Rotated >= 1)
        uv = vec2(texcoord0.y, texcoord0.x);
    else
        uv = vec2(texcoord0.x, 1.0 - texcoord0.y);
    uv = uv * _MainTex_ST.xy + _MainTex_ST.zw;
    return uv;
}

void main()
{
    gl_Position = u_MVP * position;
    uv0 = getuv(_Atlas_Rotated, _MainTex_ST);
    ucolor = color;
}
// DO_NOT_PATCH_ME
