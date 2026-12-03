precision highp float;

uniform float u_step_x;
uniform float u_step_y;
uniform float u_offset_x;
uniform float u_offset_y;
uniform float u_direction;
uniform float u_intensity7;

attribute vec2 position;
attribute vec2 texcoord0;
varying vec2 uv0;
//uniform mat4 u_MVP;

varying vec2 v_uv[9];

#define PI 3.14159265359
void main() 
{ 
    float a = PI * u_direction;
    float s = sin(a);
    float c = cos(a);

    mat2 M = mat2(c, s, -s, c);
    vec2 T = vec2(u_step_x, u_step_y);
    vec2 S = T * u_intensity7;
    vec2 O = texcoord0 + vec2(u_offset_x, u_offset_y) * T;

    v_uv[0] = O;
    v_uv[1] = O + M * vec2(1.407333, 0.0) * S;
    v_uv[2] = O - M * vec2(1.407333, 0.0) * S;
    v_uv[3] = O + M * vec2(3.294215, 0.0) * S;
    v_uv[4] = O - M * vec2(3.294215, 0.0) * S;
    v_uv[5] = O + M * vec2(5.351806, 0.0) * S;
    v_uv[6] = O - M * vec2(5.351806, 0.0) * S;
    v_uv[7] = O + M * vec2(7.302940, 0.0) * S;
    v_uv[8] = O - M * vec2(7.302940, 0.0) * S;

    gl_Position = vec4(position, 0.0, 1.0);
}
