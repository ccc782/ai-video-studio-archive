precision highp float;

attribute vec4 position;
attribute vec2 uv;

uniform mat4 u_MVP;
varying vec2 uv0;
varying vec2 uv1;

void main()
{
    gl_Position = u_MVP * position;
    uv0 = uv;
    // uv0.y = uv0.y + 0.085;
    // uv0.y = 1.0- uv0.y;
    uv1 = gl_Position.xy / gl_Position.w * 0.5 + 0.5;
  
}

