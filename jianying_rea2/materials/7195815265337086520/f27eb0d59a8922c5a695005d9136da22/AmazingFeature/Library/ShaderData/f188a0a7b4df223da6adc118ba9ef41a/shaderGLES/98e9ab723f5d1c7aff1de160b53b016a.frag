precision highp float;
varying highp vec2 uv0;
uniform sampler2D u_albedo;
uniform vec2 u_ScreenParams;
uniform vec2 u_Scale;
uniform vec2 u_Offset;
uniform float u_Rotate;
uniform float u_Evolution;
uniform float u_Complexity;
uniform vec4 u_Time;
uniform float u_SubImpact;
uniform float u_SubScale;
uniform float u_SubRotate;
uniform vec2 u_SubOffset;
uniform int u_Type;
uniform float u_Contrast;
uniform float u_Brightness;
#define PI 3.1415926
#define HASHSCALE3 vec3(.1031, .1030, .3973)
float hash21(vec2 p){
    vec2 p2 = fract(p*1324.518);
    p2+=dot(p2,p2.yx+22.222);
    return fract((p2.x+p2.y)*p2.y);
}
vec2 random2(vec2 p, vec2 seed){

    float n = hash21((p.xy));
    float evol = seed.x + n;
    vec2 p2 = fract((p.xy)*(34.532+floor(evol) * 4.412 + (seed.y) * HASHSCALE3.x));
    p2+=dot(p2+12.153,p2.yx+15.434);
    vec2 result1 = fract((p2.xy+p2.yx)*p2.yx);

    vec2 p22 = fract((p.xy)*(34.532+floor(evol+1.0) * 4.412 + (seed.y) * HASHSCALE3.x));
    p22+=dot(p22+12.153,p22.yx+15.434);
    
    vec2 result2 = fract((p22.xy+p22.yx)*p22.yx);

    return mix(result1, result2, fract(evol));
}
vec2 rotate(vec2 uv, float theta)
{
    uv.y *= u_ScreenParams.y / u_ScreenParams.x;
    float sint = sin(theta);
    float cost = cos(theta);
    mat2 rot = mat2(
        cost, sint,
        -sint, cost
    );
    uv = rot * uv;
    uv.y *= u_ScreenParams.x / u_ScreenParams.y;
    return uv;
}


vec4 BS_A = vec4(   3.0,  -6.0,   0.0,  4.0 ) /  6.0;
vec4 BS_B = vec4(  -1.0,   6.0, -12.0,  8.0 ) /  6.0;
vec4 RE_A = vec4(  21.0, -36.0,   0.0, 16.0 ) / 18.0;
vec4 RE_B = vec4(  -7.0,  36.0, -60.0, 32.0 ) / 18.0;
vec4 CR_A = vec4(   3.0,  -5.0,   0.0,  2.0 ) /  2.0;
vec4 CR_B = vec4(  -1.0,   5.0,  -8.0,  4.0 ) /  2.0;
        
vec4 powers( float x ) { return vec4(x*x*x, x*x, x, 1.0); }

vec4 ca, cb;

vec2 spline( float x, vec2 c0, vec2 c1, vec2 c2, vec2 c3 )
{
    return c0 * dot( cb, powers(x + 1.0)) + 
           c1 * dot( ca, powers(x      )) +
           c2 * dot( ca, powers(1.0 - x)) +
           c3 * dot( cb, powers(2.0 - x));
}

vec2 interpolation(vec2 uv, vec2 seed)
{
    vec2 ratio = vec2(720.0) * u_ScreenParams.xy / min(u_ScreenParams.x, u_ScreenParams.y);
    vec2 _uv = floor(uv * ratio.xy / 64.0);
    vec2 _fuv = fract(uv * ratio.xy / 64.0);
    vec4 ofsx = vec4(-1.0, 0.0, 1.0, 2.0);
    vec4 ofsy = vec4(-1.0, 0.0, 1.0, 2.0);
    // vec3 ofs = vec3(0.0, 1.0, -1.0);
    vec2 n4 = random2(_uv + vec2(ofsx.y, ofsy.y), seed);
    vec2 n7 = random2(_uv + vec2(ofsx.z, ofsy.y), seed);
    vec2 n10 = random2(_uv + vec2(ofsx.y, ofsy.z), seed);
    vec2 n13 = random2(_uv + vec2(ofsx.z, ofsy.z), seed);
    
    // _fuv = vec2(0.0);
    // // vec2 _fuv1 = _fuv * _fuv * _fuv * (_fuv * (_fuv * 6.0 - 15.0) + 10.0);
    // vec2 _fuv2 = smoothstep(0.0, 1.0, _fuv);
    // // vec2 _fuv1 = max(vec2(0.0), -(_fuv - 0.5));
    // // vec2 _fuv2 = max(vec2(0.0), _fuv - 0.5);
    // vec2 n47 = mix(n4, n7, _fuv2.x);
    // vec2 n1013 = mix(n10, n13, _fuv2.x);

    // n4 = mix(n47, n1013, _fuv2.y);



    vec2 n1 = random2(_uv + vec2(ofsx.x, ofsy.x), seed);
    vec2 n2 = random2(_uv + vec2(ofsx.y, ofsy.x), seed);
    vec2 n3 = random2(_uv + vec2(ofsx.x, ofsy.y), seed);
    vec2 n5 = random2(_uv + vec2(ofsx.z, ofsy.x), seed);
    vec2 n6 = random2(_uv + vec2(ofsx.w, ofsy.x), seed);
    vec2 n8 = random2(_uv + vec2(ofsx.w, ofsy.y), seed);
    vec2 n9 = random2(_uv + vec2(ofsx.x, ofsy.z), seed);
    vec2 n11 = random2(_uv + vec2(ofsx.x, ofsy.w), seed);
    vec2 n12 = random2(_uv + vec2(ofsx.y, ofsy.w), seed);
    vec2 n14 = random2(_uv + vec2(ofsx.w, ofsy.z), seed);
    vec2 n15 = random2(_uv + vec2(ofsx.z, ofsy.w), seed);
    vec2 n16 = random2(_uv + vec2(ofsx.w, ofsy.w), seed);
    n1 = spline(_fuv.y, spline( _fuv.x, n1, n2, n5, n6),
                        spline( _fuv.x, n3, n4, n7, n8),
                        spline( _fuv.x, n9, n10, n13, n14),
                        spline( _fuv.x, n11, n12, n15, n16));

    return n1;
}

vec2 fractal_noise(vec2 uv, float complexity, float evolution, float subImpact,
                    float subScale, float subRotate, vec2 subOffset)
{
    // float ic = floor(complexity);
    // float fc = fract(complexity);
    float ie = (evolution);
    // float fe = fract(evolution);
    vec2 layer = interpolation(uv, vec2(ie, 1.0));
    // float sumWeight = 1.0;
    // float weight = subImpact;
    vec2 sum = layer * 1.0;
    // for (float i = 2.0; i <= ic; i += 1.0)
    // {
    //     uv -= subOffset / u_ScreenParams.xy;
    //     uv = rotate(uv, subRotate * PI / 180.0);
    //     uv *= subScale;

    //     layer = interpolation(uv, vec2(ie, floor(i))) * weight;

    //     sumWeight += weight;
    //     weight *= subImpact;
    //     sum += layer;
    // }
    // uv -= subOffset / u_ScreenParams.xy;
    // uv = rotate(uv, subRotate * PI / 180.0);
    // uv *= subScale;
    // layer = interpolation(uv, vec2(ie, floor(ic + 1.0))) * weight * fc;
    // sumWeight += weight * fc;
    // sum += layer;
    // sum /= sumWeight;
    return clamp(sum, 0.0, 1.0);
}
vec4 encode(float gray)
{
    vec4 res = vec4(0.0, 0.0, 0.0, 0.0);
    gray *= 255.0;
    res.x = floor(gray) / 255.0;

    gray = fract(gray);
    gray *= 255.0;
    res.y = floor(gray) / 255.0;

    gray = fract(gray);
    gray *= 255.0;
    res.z = floor(gray) / 255.0;

    // gray = fract(gray);
    // gray *= 255.0;
    gray = fract(gray);
    res.w = gray;
    return res;
}
void main()
{
    vec2 uv = uv0;
    vec2 ratio = vec2(720.0) * u_ScreenParams.xy / min(u_ScreenParams.x, u_ScreenParams.y);
    uv -= u_Offset;
    uv = rotate(uv, u_Rotate * PI / 180.0);
    uv -= 0.5;
    uv = uv * (100. / u_Scale);
    uv += 0.5;
    ca = BS_A;
    cb = BS_B;
    float evolution = u_Evolution * 0.0111111;
    vec2 n = fractal_noise(uv, clamp(u_Complexity, 1.0, 10.0), evolution, u_SubImpact, 100.0 / u_SubScale, u_SubRotate, vec2(u_SubOffset));
    n -= 0.5;
    n *= u_Contrast / 100.0;
    n += 0.5;
    n += u_Brightness / 100.0;
    gl_FragColor = vec4(encode(n.x));
}