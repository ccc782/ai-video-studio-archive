precision highp float;
varying highp vec2 uv0;
uniform sampler2D inputTexture;
uniform sampler2D inputTexture_2;
uniform float u_opacity;
uniform sampler2D _MainTex;

void main() {
    vec4 seqColor = texture2D(_MainTex, uv0);
    vec4 inputColor = texture2D(inputTexture, uv0);
    vec4 inputColor_2 = texture2D(inputTexture_2, uv0);
    gl_FragColor = mix(inputColor, inputColor_2, (1.0 - seqColor.r) * u_opacity);
}
