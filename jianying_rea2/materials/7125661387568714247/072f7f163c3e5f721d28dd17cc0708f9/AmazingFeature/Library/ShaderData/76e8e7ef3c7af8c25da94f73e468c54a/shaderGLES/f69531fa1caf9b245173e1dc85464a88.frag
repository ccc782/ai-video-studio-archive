precision lowp float;
varying highp vec2 uv0;
uniform sampler2D u_blurA4;
uniform sampler2D u_blurB4;
uniform sampler2D u_input1;
uniform sampler2D u_input2;
uniform float u_exp0;
uniform float u_exp1;
uniform float u_mix;

vec3 unpremultiply (vec3 color, float alpha) {
    float eq0 = step(0.0, -alpha);
    return color / (alpha + eq0) * (1.0 - eq0);
}
void main()
{
    vec4 src0 = texture2D(u_blurA4, uv0);
    vec4 src1 = texture2D(u_blurB4, uv0);

    vec3 rgb0 = unpremultiply(src0.rgb, src0.a);
    vec3 rgb1 = unpremultiply(src1.rgb, src1.a);

    rgb0 = clamp(rgb0 * u_exp0, 0.0, 1.0);
    rgb1 = clamp(rgb1 * u_exp1, 0.0, 1.0);

    src0.rgb = rgb0 * src0.a;
    src1.rgb = rgb1 * src1.a;

    gl_FragColor = mix(src0, src1, u_mix);
    // gl_FragColor = mix( texture2D(u_input1, uv0),  texture2D(u_input2, uv0), 0.5);
    // gl_FragColor = texture2D(u_blurA4, uv0);
}
