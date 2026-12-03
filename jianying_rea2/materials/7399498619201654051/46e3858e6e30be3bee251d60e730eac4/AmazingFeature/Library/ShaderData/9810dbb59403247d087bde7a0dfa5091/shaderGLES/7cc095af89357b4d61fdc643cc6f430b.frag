precision highp float;

uniform sampler2D inputImageTexture;
varying vec2 uv;

uniform int inputWidth;
uniform int inputHeight;

void main()
{
    gl_FragColor = texture2D(inputImageTexture, uv);;
}
