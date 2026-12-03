precision highp float;

uniform vec2 u_screen_size;
uniform vec2 u_size;
uniform vec2 u_position;
uniform vec2 u_anchor;
uniform float u_scale;
uniform float u_angle;

attribute vec4 a_position;
attribute vec2 a_texcoord0;

varying vec2 v_uv;
varying vec2 v_uv1;


vec2 transform (vec2 screen_size, vec2 image_size, vec2 translate, vec2 anchor, vec2 scale, float rotate, vec2 uv) {
    float R = rotate * 0.01745329251;
    float c = cos(R);
    float s = sin(R);

    vec2 rx = vec2(c, s);
    vec2 ry = vec2(-s, c);

    vec2 origin = translate * screen_size;
    vec2 p = uv * screen_size - origin;
    p = vec2(dot(rx, p), dot(ry, p));
    p /= image_size * scale;
    p += anchor;
    return p;
}

void main() {
    v_uv = a_texcoord0;
    v_uv1 = transform(u_screen_size, u_size, u_position, u_anchor, vec2(u_scale), u_angle, a_texcoord0);
    gl_Position = a_position;
}
