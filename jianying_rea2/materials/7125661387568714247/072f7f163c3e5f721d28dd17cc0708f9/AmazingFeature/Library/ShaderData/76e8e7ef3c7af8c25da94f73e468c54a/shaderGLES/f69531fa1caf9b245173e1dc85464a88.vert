precision highp float;


attribute vec2 position;
attribute vec2 texcoord0;
varying vec2 uv0;
//uniform mat4 u_MVP;

void main() 
{ 
    uv0 = texcoord0;
    gl_Position = vec4(position, 0.0, 1.0);
}
