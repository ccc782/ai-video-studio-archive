precision highp float;

attribute vec2 position;
attribute vec2 texcoord0;
varying vec2 fTexCoord;
uniform mat4 u_MVP;
uniform float u_size;
uniform float u_shift;

void main()
{
    fTexCoord.x = texcoord0.x;
    fTexCoord.y  = 1.0 - texcoord0.y;
    vec2 positionSize = position*u_size;
    gl_Position = u_MVP * vec4(positionSize.x, positionSize.y + u_shift, 0.0, 1.);
}
