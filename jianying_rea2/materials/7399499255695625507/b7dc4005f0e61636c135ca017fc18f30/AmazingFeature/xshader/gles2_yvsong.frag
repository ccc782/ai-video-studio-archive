precision highp float;

varying vec2 fTexCoord;
varying vec2 uv1;
uniform sampler2D bgTex;
uniform sampler2D orgTex;
uniform float u_Time;
uniform float u_NoiseIntensity;
uniform float unialpha;


void main() 
{
    vec4 bgCol = texture2D(bgTex, uv1);
    vec4 orgCol = texture2D(orgTex, uv1);
    // gl_FragColor = bgCol;//mix(bgCol,orgCol,0.50);
    gl_FragColor =smoothstep(0.1-0.01,0.1+0.01,unialpha)*bgCol + smoothstep(0.9-0.01,0.9+0.01,1.0-unialpha)*mix(orgCol,bgCol,10.0*unialpha);
    // gl_FragColor.rgb = vec3(bg_gray);
}
