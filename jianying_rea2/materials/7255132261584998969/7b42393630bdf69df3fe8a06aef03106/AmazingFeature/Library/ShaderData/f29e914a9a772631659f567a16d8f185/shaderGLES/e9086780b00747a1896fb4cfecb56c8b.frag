precision highp float;

uniform sampler2D u_base;
uniform sampler2D u_mask;
uniform float u_opacity;

varying vec2 v_uv;
varying vec2 v_uv1;


vec4 texture2Dmirror (sampler2D tex, vec2 uv) {
    uv = mod(uv, 2.0);
    uv = mix(uv, 2.0 - uv, step(vec2(1.0), uv));
    return texture2D(tex, fract(uv));
}

void main() {
    vec4 base = texture2Dmirror(u_base, v_uv1);
    vec4 mask = texture2Dmirror(u_mask, vec2(v_uv1.x, 1.0 - v_uv1.y));
    base *= mask.r * u_opacity;
    gl_FragColor = base;
}
