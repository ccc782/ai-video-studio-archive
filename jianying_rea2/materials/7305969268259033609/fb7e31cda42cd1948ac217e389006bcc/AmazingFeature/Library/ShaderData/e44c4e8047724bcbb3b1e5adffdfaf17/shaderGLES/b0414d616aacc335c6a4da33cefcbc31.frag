precision highp float;
varying highp vec2 uv0;
uniform sampler2D inputTexture;
uniform sampler2D inputTexture1;
uniform float reset;
uniform vec4 u_ScreenParams;


vec2 flip_uv(vec2 uv)
{
    return abs(mod(uv + 1., 2.) - 1.0);
}

void main()
{
    vec2 uv = uv0;
    // uv.x *= u_ScreenParams.x / u_ScreenParams.y;
    // uv.y = (1. - uv.y);
    gl_FragColor = texture2D(inputTexture, uv);
    if(reset > 0.5){
        // uv.y = (1. - uv.y);
        gl_FragColor = texture2D(inputTexture1, uv);
    }
}
