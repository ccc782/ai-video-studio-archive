precision highp float;

attribute vec4 position;
attribute vec2 texcoord0;

varying vec2 fTexCoord;
varying vec2 uv1;

uniform mat4 u_MVP;
uniform float sizeFactor;
uniform float yOffset;

void main()
{
    fTexCoord.xy = texcoord0.xy;
    vec4 screenPos = u_MVP * position;
    uv1 = screenPos.xy/screenPos.w*0.5+0.5;
    gl_Position = screenPos;
}
