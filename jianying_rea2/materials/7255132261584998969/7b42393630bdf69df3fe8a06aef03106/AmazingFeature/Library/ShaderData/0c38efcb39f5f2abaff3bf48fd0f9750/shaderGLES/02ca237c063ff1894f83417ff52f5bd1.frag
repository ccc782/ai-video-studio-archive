precision highp float;

uniform sampler2D u_texR;
uniform sampler2D u_texG;
uniform sampler2D u_texB;

varying vec2 v_uv;


void main() {
    vec4 colR = texture2D(u_texR, v_uv);
    vec4 colG = texture2D(u_texG, v_uv);
    vec4 colB = texture2D(u_texB, v_uv);
    float a = max(max(colR.a, colG.a), colB.a);

    gl_FragColor = vec4(colR.r, colG.g, colB.b, a);
}
