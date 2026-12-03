precision highp float;
varying highp vec2 uv0;
uniform sampler2D inputTex;


void main()
{

    
    vec4 src = texture2D(inputTex, uv0);
    
    gl_FragColor = src;
}
