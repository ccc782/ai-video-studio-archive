precision highp float;

uniform sampler2D u_tex;
uniform float u_threshold;

varying vec2 v_uv;

void main () {
    vec4 base = texture2D(u_tex, v_uv);
    vec3 c = base.rgb;
    float a = clamp((dot(c, c) * 0.333333 - u_threshold) * 5.0, 0.0, 1.0);
    gl_FragColor = vec4(a, a, a, 1.0) * base.a;
}