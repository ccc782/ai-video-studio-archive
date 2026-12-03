precision highp float;
varying highp vec2 uv0;
uniform sampler2D u_albedo;
uniform sampler2D inputTexture;
uniform sampler2D inputTexture1;
uniform float mixImgIns;

uniform vec4 u_ScreenParams;

void main()
{
    vec4 col=texture2D(inputTexture,uv0);

    vec4 col1=texture2D(inputTexture1,uv0);
    
    vec4 resultCol=mix(col,col1,mixImgIns);
    gl_FragColor=vec4(resultCol);
}
