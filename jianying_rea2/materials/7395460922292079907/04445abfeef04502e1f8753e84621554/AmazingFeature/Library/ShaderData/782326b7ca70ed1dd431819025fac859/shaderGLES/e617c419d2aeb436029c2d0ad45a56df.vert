precision highp float;

attribute vec2 position;
attribute vec2 texcoord0;
varying vec2 fTexCoord;
uniform mat4 u_MVP;
uniform float u_size;
varying vec4 screenPos;
uniform float downoffset;
uniform float leftoffset;
void main()
{
    fTexCoord.x = texcoord0.x;
    fTexCoord.y  = 1.0 - texcoord0.y;
    screenPos=u_MVP * vec4(position * u_size+vec2(leftoffset,downoffset), 0.0, 1.0);
    gl_Position = screenPos;
}
