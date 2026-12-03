precision highp float;

varying vec2 uv0;

uniform sampler2D srcTex;
uniform sampler2D eyeLineTex;
uniform sampler2D inputTex;
uniform sampler2D srcEyeLineTex;
uniform sampler2D colTex;
uniform vec2 u_ScreenParams;
uniform float u_Index;
uniform float eye_alpha;
uniform vec4 u_Time;
uniform float u_EyeLightStrength;
uniform float u_SrcStrength;
uniform float u_Alpha;

vec3 rgb2hsv(vec3 c)
{
    vec4 K = vec4(0.0, -1.0 / 3.0, 2.0 / 3.0, -1.0);
    vec4 p = mix(vec4(c.bg, K.wz), vec4(c.gb, K.xy), step(c.b, c.g));
    vec4 q = mix(vec4(p.xyw, c.r), vec4(c.r, p.yzx), step(p.x, c.r));

    float d = q.x - min(q.w, q.y);
    float e = 1.0e-10;
    return vec3(abs(q.z + (q.w - q.y) / (6.0 * d + e)), d / (q.x + e), q.x);
}

vec3 hsv2rgb(vec3 c)
{
    vec4 K = vec4(1.0, 2.0 / 3.0, 1.0 / 3.0, 3.0);
    vec3 p = abs(fract(c.xxx + K.xyz) * 6.0 - K.www);
    return c.z * mix(K.xxx, clamp(p - K.xxx, 0.0, 1.0), c.y);
}

void main()
{
    vec4 inputColor = texture2D(inputTex, uv0);
    vec4 src = texture2D(srcTex, uv0);
    vec4 eyeLine = texture2D(eyeLineTex, uv0);
    vec4 srcEyeLine = texture2D(srcEyeLineTex, uv0);
    vec4 col = texture2D(colTex, vec2(u_Index, 0.5));
    eyeLine = 1. - exp(-eyeLine);
    eyeLine *= col;
    eyeLine.rgb = rgb2hsv(eyeLine.rgb);
    eyeLine.g *= 1.5;
    eyeLine.rgb = hsv2rgb(eyeLine.rgb);
    // eyeLine = mix(eyeLine * u_EyeLightStrength, srcEyeLine * u_SrcStrength, srcEyeLine.a);
    eyeLine = eyeLine * u_EyeLightStrength + srcEyeLine * u_SrcStrength;
    src = src * (1. - eyeLine.a) * u_Alpha + eyeLine;
    gl_FragColor = src + (1. - src.a) * inputColor;
}
