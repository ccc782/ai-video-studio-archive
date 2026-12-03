precision lowp float;
varying highp vec2 uv0;
uniform sampler2D u_InputTex1;
uniform sampler2D u_InputTex2;
uniform float u_Flag;
uniform vec2 u_Offset;
vec2 flip_uv(vec2 uv)
{
    vec2 z = abs(mod(uv + 1., 2.) - 1.0);
    return z;
}
void main()
{
    vec2 uv = vec2(uv0.x, uv0.y) - u_Offset;
    uv = flip_uv(uv);
    vec4 oriColor1 = texture2D(u_InputTex1, uv);
    vec4 oriColor2 = texture2D(u_InputTex2, uv);
    gl_FragColor = mix(oriColor1, oriColor2, u_Flag);
    // gl_FragColor = oriColor2;
}