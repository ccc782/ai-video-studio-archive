precision highp float;

uniform sampler2D u_base;
uniform sampler2D u_mask;

varying vec2 v_uv;


void main() {
    vec4 base = texture2D(u_base, v_uv);
    vec4 mask = texture2D(u_mask, vec2(v_uv.x, 1.0 - v_uv.y));

    base *= mask.r;
    gl_FragColor = base;
}
