precision highp float;

uniform vec2 u_screenSize;
uniform vec2 u_spriteSize;
uniform float u_scaleA;
uniform float u_scaleB;
uniform float u_rotate;

attribute vec4 a_position;
attribute vec2 a_texcoord0;

varying vec2 v_uvA;
varying vec2 v_uvB;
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

void main () {
    v_uvA = transform(u_screenSize, u_screenSize, vec2(0.5), vec2(0.5), vec2(u_scaleA), 0.0, a_texcoord0);
    v_uvB = transform(u_screenSize, u_screenSize, vec2(0.5), vec2(0.5), vec2(u_scaleB), 0.0, a_texcoord0);
    v_uv1 = transform(u_screenSize, u_spriteSize, vec2(0.5), vec2(0.5), vec2(1.0), u_rotate, a_texcoord0);
    v_uv1.y = 1.0 - v_uv1.y;
    gl_Position = a_position;
}
