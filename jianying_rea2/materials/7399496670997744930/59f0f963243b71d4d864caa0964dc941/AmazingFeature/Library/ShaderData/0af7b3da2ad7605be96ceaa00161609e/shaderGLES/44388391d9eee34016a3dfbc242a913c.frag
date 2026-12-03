precision highp float;

varying vec2 uv;
uniform sampler2D inputImageTexture;
uniform vec4 u_ScreenParams;



void main()
{
    gl_FragColor = texture2D(inputImageTexture, uv);
}
