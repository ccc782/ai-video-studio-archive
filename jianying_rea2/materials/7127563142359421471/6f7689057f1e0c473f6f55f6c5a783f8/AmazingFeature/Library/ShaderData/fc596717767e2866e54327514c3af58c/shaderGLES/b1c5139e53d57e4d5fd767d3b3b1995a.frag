precision highp float;

varying vec2 fTexCoord;
uniform sampler2D u_FBOTexture;

uniform float angle_intensity;
uniform float trans_scale;

uniform vec2 rotate_center;

uniform vec2 u_ScreenParams;

uniform float light_intensity;

uniform float max_angle;

const float PI = 3.1415926;

vec2 rotate(vec2 _u, float angle){
    float rad = angle/180.*PI;
    vec2 center = vec2(rotate_center.x, rotate_center.y);
    center = vec2(0.5, 0.5);
    vec2 u = _u;
    u -= center;
    u.y *= u_ScreenParams.y/u_ScreenParams.x;
    u *= mat2(cos(rad), -sin(rad), sin(rad), cos(rad));
    u.y /= u_ScreenParams.y/u_ScreenParams.x;
    u += center;
    return u;
}

vec2 mirror(vec2 x){
    return abs(mod(x-1.,2.)-1.);
}

vec3 rgb2hsv(vec3 c)
{
    vec4 K = vec4(0.0, -1.0 / 3.0, 2.0 / 3.0, -1.0);
    vec4 p = mix(vec4(c.bg, K.wz), vec4(c.gb, K.xy), step(c.b, c.g));
    vec4 q = mix(vec4(p.xyw, c.r), vec4(c.r, p.yzx), step(p.x, c.r));

    float d = q.x - min(q.w, q.y);
    float e = 1.0e-10;
    return vec3(abs(q.z +  (q.w - q.y) / (6.0 * d + e)), d / (q.x + e), q.x);
}

vec3 hsv2rgb(vec3 c)
{
    vec4 K = vec4(1.0, 2.0 / 3.0, 1.0 / 3.0, 3.0);
    vec3 p = abs(fract(c.xxx + K.xyz) * 6.0 - K.www);
    return c.z * mix(K.xxx, clamp(p - K.xxx, 0.0, 1.0), c.y);
}

void main()
{
    vec2 uv1 = fTexCoord;
    uv1 -= 0.5;
    uv1 *= trans_scale;
    uv1 += 0.5;

    vec4 res = vec4(0);
    const int sample = 50;
    for(int i=0; i<sample; i++){
        float angle = mix(0., max_angle, float(i)/float(sample));
        res += texture2D(u_FBOTexture, mirror(rotate(uv1, angle * angle_intensity)));
    }
    res /= float(sample);

    vec3 hsv = rgb2hsv(res.rgb);
    hsv.y *= light_intensity;
    res.rgb = hsv2rgb(hsv);
    res.rgb *= light_intensity;
    // res = vec4(fTexCoord,0,1);
    // res = vec4(1,0,0,1);
    gl_FragColor = res;
}