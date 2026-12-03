precision highp float;
varying vec2 uv0;

uniform sampler2D inputImageTexture;

void main(void) 
{
    vec4 curColor = texture2D(inputImageTexture,uv0);
    vec4 resultColor = curColor;

    gl_FragColor = resultColor;
}
