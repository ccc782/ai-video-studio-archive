precision highp float;
precision highp int;

uniform mediump sampler2D u_imageTexture;

varying vec2 v_imageTexCoord;

void main()
{
    gl_FragData[0] = texture2D(u_imageTexture, v_imageTexCoord);
}

