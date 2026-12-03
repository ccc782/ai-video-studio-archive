#define AE_USE_DIR_SOFTSHADOW_PCF_OLD tmp_value
precision highp float;
varying highp vec2 uv0;
uniform sampler2D u_InputTex;
uniform float u_Intensity;
uniform float u_Offset;
uniform float u_GrayscaleCorrect;


vec3 unpremultiply (vec3 color, float alpha) {
    return color / (alpha + 0.0001);
}

vec4 ExposureLighten(vec4 col) {
    vec3 rgb = unpremultiply(col.rgb, col.a);
    rgb *= pow(0.75, -u_Intensity);
    rgb += u_Offset;
    rgb = pow(rgb, vec3(1.0 / u_GrayscaleCorrect));
    return vec4(rgb, 1.0) * col.a;
}

void main()
{
    vec4 res=texture2D(u_InputTex, uv0);
    res = ExposureLighten(res);
    gl_FragColor = res;
}
