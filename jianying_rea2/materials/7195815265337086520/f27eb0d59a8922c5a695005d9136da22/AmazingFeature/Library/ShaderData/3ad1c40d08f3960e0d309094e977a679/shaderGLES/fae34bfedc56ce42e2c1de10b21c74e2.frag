precision highp float;
varying highp vec2 uv0;
uniform sampler2D u_RT1;
uniform sampler2D u_RT3;
uniform vec2 u_Amount;
uniform vec2 u_ScreenParams;
uniform float u_Exposure;
uniform float u_GrayCorrection;
float decode(vec4 g)
{
    float ret = 0.0;
    ret = g.x + g.y / 255.0 + g.z / (65025.0) + g.w / (16581375.0);
    return ret;
}
vec2 flip_uv(vec2 uv)
{
    vec2 z = abs(mod(uv + 1., 2.) - 1.0);
    return z;
}
void main()
{
    vec2 ratio = vec2(1080.0) * u_ScreenParams.xy / min(u_ScreenParams.x, u_ScreenParams.y);
    vec2 newuv0 = vec2(uv0.x,1.0 - uv0.y);
    vec4 warpColor = texture2D(u_RT1, newuv0);
    float x = decode(warpColor);
    vec2 offset = vec2(x * 2.0 - 1.0);
    vec2 uv = uv0 + offset * u_Amount / ratio;
    vec4 oriColor = texture2D(u_RT3, flip_uv(uv));

    x = pow(max(u_Exposure, 0.0) * 0.263, 2.92) + pow(max(u_Exposure, 0.0) * 0.34, 0.92);
    oriColor *= (max(x, 0.0) + 1.0);
    oriColor.rgb = pow(oriColor.rgb, vec3(1.0 / u_GrayCorrection));
    gl_FragColor = vec4(oriColor);
    // gl_FragColor = vec4(1.);
    // gl_FragColor = texture2D(u_RT1, newuv0);
}
