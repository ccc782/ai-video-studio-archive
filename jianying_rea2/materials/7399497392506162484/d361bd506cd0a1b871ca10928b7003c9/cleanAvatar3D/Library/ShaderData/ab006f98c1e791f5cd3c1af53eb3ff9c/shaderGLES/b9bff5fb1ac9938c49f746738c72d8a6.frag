precision lowp float;
varying highp vec2 uv0;
varying highp vec2 mattingUV;

uniform float _alpha;
uniform highp vec4 _Atlas_InnerTex_ST;
uniform sampler2D _MainTex;

uniform float hue;
vec3 ChangeHue(vec3 col, float h){
    float shift = 2.0*h*3.1415926535;
    vec3 m = vec3(cos(shift), -sin(shift) * .57735, 0);
    m = vec3(m.xy, -m.y) + (1. - m.x) * .33333;
    return mat3(m, m.zxy, m.yzx) * col;
}


vec4 getcolor(vec2 uv, vec4 _Atlas_InnerTex_ST, sampler2D _MainTex )
{
    vec4 color;

    if (uv.x < _Atlas_InnerTex_ST.z || uv.x > _Atlas_InnerTex_ST.z + _Atlas_InnerTex_ST.x)
        color = vec4(0.0, 0.0, 0.0, 0.0);
    else if (uv.y < _Atlas_InnerTex_ST.w || uv.y > _Atlas_InnerTex_ST.w + _Atlas_InnerTex_ST.y)
        color = vec4(0.0, 0.0, 0.0, 0.0);
    else
        color = texture2D(_MainTex, uv);
    return color;
}

void main(void)
{
    gl_FragColor = getcolor(uv0, _Atlas_InnerTex_ST, _MainTex);
    gl_FragColor.rgb = ChangeHue(gl_FragColor.rgb,hue);
    // gl_FragColor = vec4(0,0,_alpha,1);
}
