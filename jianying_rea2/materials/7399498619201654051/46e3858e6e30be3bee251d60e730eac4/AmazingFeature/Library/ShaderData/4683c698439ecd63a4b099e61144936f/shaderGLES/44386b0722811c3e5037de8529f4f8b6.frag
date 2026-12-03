// precision lowp float;
// varying highp vec2 uv0;
// varying highp vec2 uv1;
// uniform sampler2D u_albedo;
// uniform float maskSize;

// // Grab from https://www.shadertoy.com/view/4djSRW
// #define MOD3 vec3(.1031, .11369, .13787)
// //#define MOD3 vec3(443.8975,397.2973, 491.1871)
// float hash31(vec3 p3)
// {
//     p3 = fract(p3 * MOD3);
//     p3 += dot(p3, p3.yzx + 19.19);
//     return -1.0 + 2.0 * fract((p3.x + p3.y) * p3.z);
// }

// vec3 hash33(vec3 p3)
// {
//     p3 = fract(p3 * MOD3);
//     p3 += dot(p3, p3.yxz + 19.19);
//     return -1.0 + 2.0 * fract(vec3((p3.x + p3.y) * p3.z, (p3.x + p3.z) * p3.y, (p3.y + p3.z) * p3.x));
// }

// float perlin_noise(vec3 p)
// {
//     vec3 pi = floor(p);
//     vec3 pf = p - pi;

//     vec3 w = pf * pf * (3.0 - 2.0 * pf);

//     return mix(
//         mix(
//             mix(dot(pf - vec3(0, 0, 0), hash33(pi + vec3(0, 0, 0))),
//                 dot(pf - vec3(1, 0, 0), hash33(pi + vec3(1, 0, 0))),
//                 w.x),
//             mix(dot(pf - vec3(0, 0, 1), hash33(pi + vec3(0, 0, 1))),
//                 dot(pf - vec3(1, 0, 1), hash33(pi + vec3(1, 0, 1))),
//                 w.x),
//             w.z),
//         mix(
//             mix(dot(pf - vec3(0, 1, 0), hash33(pi + vec3(0, 1, 0))),
//                 dot(pf - vec3(1, 1, 0), hash33(pi + vec3(1, 1, 0))),
//                 w.x),
//             mix(dot(pf - vec3(0, 1, 1), hash33(pi + vec3(0, 1, 1))),
//                 dot(pf - vec3(1, 1, 1), hash33(pi + vec3(1, 1, 1))),
//                 w.x),
//             w.z),
//         w.y);
// }

// uniform float glitchStrength;

// void main()
// {
//     vec2 uv = uv1;
//     //    uv.t = 1.0 - uv.t;

//     float x = uv.s;
//     float y = uv.t;

//     //
//     // float glitchStrength = (iMouse.y + 55.55)/iResolution.y * 5.0;
//     // float glitchStrength = perlin_noise(vec3(0.0,0.0,u_Time.z)) * 0.5 + 0.5;
//     // float glitchStrength = 0.5;
//     // get snapped position
//     float psize = 0.04 * glitchStrength;
//     float psq = 1.0 / psize;

//     float px = floor(x * psq + 0.5) * psize;
//     float py = floor(y * psq + 0.5) * psize;

//     vec4 colSnap = texture2D(u_albedo, vec2(px, py));

//     float lum = pow(1.0 - (colSnap.r + colSnap.g + colSnap.b) / 3.0, glitchStrength); // remove the minus one if you want to invert luma

//     // do move with lum as multiplying factor
//     float qsize = psize * lum;

//     float qsq = 1.0 / qsize;

//     float qx = floor(x * qsq + 0.5) * qsize;
//     float qy = floor(y * qsq + 0.5) * qsize;

//     float rx = (px - qx) * lum + x;
//     float ry = (py - qy) * lum + y;

//     vec4 colMove = texture2D(u_albedo, vec2(rx, ry));

//     float mask = smoothstep(0.0, maskSize, uv0.x) * smoothstep(1.0, 1.0 - maskSize, uv0.x) * smoothstep(0.0, maskSize, uv0.y) * smoothstep(1.0, 1.0 - maskSize, uv0.y);
//     // final color
//     gl_FragColor = colMove * mask;

//     // gl_FragColor = vec4(mask);
//     // gl_FragColor = vec4(1);

//     // gl_FragColor = texture2D(u_albedo, uv1) + vec4(1,0,0,1);
//     // gl_FragColor = vec4(0.298, 0.682, 0.314, 1.0);

//     // gl_FragColor = vec4(1);
// }

precision highp float;
varying highp vec2 uv0;
varying highp vec2 uv1;
uniform float maskSize;
uniform sampler2D inputImageTexture;

uniform vec4 u_ScreenParams;
uniform float grid_num; //-5296155722091309818-474231838744537481639568218765270945213130873693101672696-6868882501921992744

uniform float iTime;

float rand(float x)
{
    return fract(sin(x) * 100000.0);
}

vec4 pixelate_square()
{
    float newTime = floor(iTime * 7.0);

    vec2 xy;
    float grid_num_time = grid_num;
    vec2 p = uv1;
    if (u_ScreenParams.x < u_ScreenParams.y)
    {
        float grid_side = float(u_ScreenParams.x) / grid_num_time;
        float grid_num_vertical = float(u_ScreenParams.y) / grid_side;
        float y_offset = float(u_ScreenParams.y) - floor(grid_num_vertical) * grid_side;
        p.y -= y_offset * 0.5 / float(u_ScreenParams.y);
        p.x = floor(p.x * grid_num_time) / grid_num_time + 0.5 / grid_num_time;
        p.y = floor(p.y * grid_num_vertical) / grid_num_vertical + 0.5 / grid_num_vertical;
        xy = vec2(rand(p.x * newTime), rand(p.y * newTime));
    }
    else
    {
        float grid_side = float(u_ScreenParams.y) / grid_num_time;
        float grid_num_horizonal = float(u_ScreenParams.x) / grid_side;
        float x_offset = float(u_ScreenParams.x) - floor(grid_num_horizonal) * grid_side;
        p.x -= x_offset * 0.5 / float(u_ScreenParams.x);
        p.x = floor(p.x * grid_num_horizonal) / grid_num_horizonal + 0.5 / grid_num_horizonal;
        p.y = floor(p.y * grid_num_time) / grid_num_time + 0.5 / grid_num_time;
        xy = vec2(rand(p.x * newTime), rand(p.y * newTime));
    }
    vec4 resultColor = texture2D(inputImageTexture, p - 0.01 * xy);
    return resultColor;
}

void main(void)
{
    vec4 resultColor = pixelate_square();

    float mask = smoothstep(0.0, maskSize, uv0.x) * smoothstep(1.0, 1.0 - maskSize, uv0.x) * smoothstep(0.0, maskSize, uv0.y) * smoothstep(1.0, 1.0 - maskSize, uv0.y);
    // final color
    gl_FragColor = resultColor * mask;
}
