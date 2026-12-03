precision highp float;
varying highp vec2 uv0;
uniform sampler2D inputTexture;

void main()
{
    gl_FragColor = texture2D(inputTexture, uv0);
}
