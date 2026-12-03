precision highp float;

varying vec2 fTexCoord;
uniform sampler2D _MainTex;


vec4 lm_inverse_premult(vec4 color)
{
    vec4 resultColor=vec4(clamp(color.rgb/color.a,0.,1.),color.a);
    return resultColor;
}

void main() 
{
    gl_FragColor = lm_inverse_premult(texture2D(_MainTex, fTexCoord));
}
