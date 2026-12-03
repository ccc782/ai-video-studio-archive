precision highp float;

varying vec2 fTexCoord;
uniform sampler2D _MainTex;
varying float alphaBackground;


vec4 lm_inverse_premult(vec4 color)
{
    vec4 resultColor=vec4(clamp(color.rgb/color.a,0.,1.),color.a);
    return resultColor;
}

void main() 
{
    vec4 colorResult = lm_inverse_premult(texture2D(_MainTex, fTexCoord));
    gl_FragColor = vec4(colorResult.rgb, colorResult.a * alphaBackground);
}
