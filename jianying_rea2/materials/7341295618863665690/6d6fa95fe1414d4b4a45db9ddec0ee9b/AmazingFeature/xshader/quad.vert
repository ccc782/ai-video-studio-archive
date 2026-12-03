precision highp float;

attribute vec2 position;
attribute vec2 texcoord0;
varying vec2 uv0;
varying vec2 uv1;
//uniform mat4 u_MVP;
void main() 
{ 
    //gl_Position = u_MVP * position;
    gl_Position = sign(vec4(position.xy, 0.0, 1.0));
    uv0 = texcoord0;
    uv1 = texcoord0;
    uv1.y = 1.0 - uv1.y;
}
