precision highp float;

attribute vec2 position;
attribute vec2 texcoord0;
varying vec2 fTexCoord;
uniform mat4 u_MVP;
uniform float alphaFactor;
varying float alphaBackground;

void main()
{
    alphaBackground = alphaFactor;
    fTexCoord.x = texcoord0.x;
    fTexCoord.y  = 1.0 - texcoord0.y;
    gl_Position = u_MVP * vec4(position, 0.0, 1.);
}
