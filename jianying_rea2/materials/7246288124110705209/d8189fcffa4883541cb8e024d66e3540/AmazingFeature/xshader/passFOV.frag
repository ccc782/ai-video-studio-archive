precision highp float;
varying highp vec2 uv0;
uniform sampler2D inputTexture;
uniform vec4 u_ScreenParams;
uniform float u_fov;
uniform float u_strength;
uniform float x2;
uniform vec2 offset;
uniform float rotateZ;
uniform vec2 scaleVec;

vec2 mirror(vec2 vec) {
    vec2 res = vec;
    if (res.x < 0.) res.x = -res.x;
    if (res.y < 0.) res.y = -res.y;
    if (res.x > 1.) res.x = 2. - res.x;
    if (res.y > 1.) res.y = 2. - res.y;
    return res;
}

#define PI 3.1415926

vec2 rot(float angle, vec2 uv)
{
    float theta = angle * PI / 180.;
    mat2 r = mat2(cos(theta), -sin(theta), sin(theta), cos(theta));
    float ratio = u_ScreenParams.x / u_ScreenParams.y;
    if (ratio < 1.) uv.x *= ratio;
    else uv.y /= ratio;
    // uv.x *= 9. / 16.;
    vec2 uv1 = uv * r;
    if (ratio < 1.) uv1.x /= ratio;
    else uv1.y *= ratio;
    return uv1;
}

void main()
{
    vec2 uv = uv0;
    vec2 ratio = (u_ScreenParams.xy / max(u_ScreenParams.x, u_ScreenParams.y));
    float scale = max(u_ScreenParams.x / u_ScreenParams.y, u_ScreenParams.y / u_ScreenParams.x);
    for (int i = 1; i < 64; ++i)
    {
        uv -= 0.5;
        uv *= ratio;
        float d = length(uv * 2.0);
        uv = uv * pow((d*d) + 1.0, -pow(u_fov * (1. / (16. / 9.)) * u_strength * 0.0059375, 3.0 + (1. - x2) * .5));
        uv /= ratio;
        // uv *= 1. + u_fov / 8000.;
        uv += 0.5;
    }
    uv -= .5;
    uv *= 1. + pow(u_fov - 10., 2.) / 18000. * smoothstep(-10., 10., u_fov - 10.) * mix(0., 2., x2);
    uv -= offset;
    uv = rot(rotateZ, uv);
    uv /= scaleVec;
    uv += .5;
    gl_FragColor = texture2D(inputTexture, mirror(uv));
}
