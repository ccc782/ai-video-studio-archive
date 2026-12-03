precision highp float;
varying highp vec2 uv0;
varying highp vec2 uv1;
uniform sampler2D u_albedo;
uniform sampler2D u_InputTex;
uniform sampler2D u_InputTex2;
uniform float u_Time;
uniform vec4 u_ScreenParams;
uniform vec4 u_HighCoeff;   
uniform vec4 u_LowCoeff;
uniform float u_Fov;
uniform float u_K;
uniform float u_B;
uniform int u_FovDirection;
uniform float u_FovRatio;

#define ARROWS_TILE_SIZE 32.0
#define ARROWS_HEAD_ANGLE 0.5
// Used for ARROWS_LINE_STYLE
#define ARROWS_HEAD_LENGTH ARROWS_TILE_SIZE/5.0

#define ARROWS_SHAFT_THICKNESS 2.0

#define ARROWS_STYLE_LINE 0

#define ARROWS_STYLE_LINE_TRIANGLE 0

float saturate( const float x)
{ 
    return clamp(x, 0.0, 1.0); 
}

vec2  saturate( const vec2 x )
{ 
    return clamp(x, 0.0, 1.0); 
}

vec3  saturate( const vec3 x )
{ 
    return clamp(x, 0.0, 1.0); 
}

vec4  saturate( const vec4 x )
{ 
    return clamp(x, 0.0, 1.0); 
}


float sdfLine(vec2 p,vec2 a,vec2 b) 
{
    vec2 ba = b - a;
    vec2 pa = p - a;
    float h = saturate(dot(pa, ba)/dot(ba, ba));
    return length(pa - h * ba );
}

float sdfLine(vec3 p, vec3 a, vec3 b) 
{
    return length(cross(p - a, p - b))/length(b - a);
}

// Computes the center pixel of the tile containing pixel pos
vec2 arrowsTileCenterCoord(vec2 pos) 
{
    return (floor(pos / ARROWS_TILE_SIZE) + 0.5) * ARROWS_TILE_SIZE;
}

// v = field sampled at tileCenterCoord(p), scaled by the length
// desired in pixels for arrows
// Returns 1.0 where there is an arrow pixel.
float arrows(vec2 p, vec2 v, vec2 resolution) 
{
    p *= resolution;

    // Make everything relative to the center, which may be fractional
    p -= arrowsTileCenterCoord(p);
        
    float mag_v = length(v);
    float mag_p = length(p);
        
    if (mag_v > 0.0) 
    {
        // Non-zero velocity case
        vec2 dir_v = v / mag_v;
        
        // We can't draw arrows larger than the tile radius, so clamp magnitude.
        // Enforce a minimum length to help see direction
        mag_v = clamp(mag_v, 5.0, ARROWS_TILE_SIZE / 2.0);

        // Arrow tip location
        v = dir_v * mag_v;
        
        // if(ARROWS_STYLE_LINE)
        {   
            // Signed distance from shaft
            float shaft = sdfLine(p, v, -v);

            // Signed distance from head
            float head = min(   sdfLine(p, v, 0.4*v + 0.2*vec2(-v.y, v.x)),
                                sdfLine(p, v, 0.4*v + 0.2*vec2(v.y, -v.x)));

            return step(min(shaft, head), 1.);
        }
        // else if(ARROWS_STYLE_LINE_TRIANGLE)
        // {
        //     // Signed distance from a line segment based on https://www.shadertoy.com/view/ls2GWG by 
        //     // Matthias Reitinger, @mreitinger

        //     // Line arrow style
        //     return saturate(1.0 + 
        //             max( ARROWS_SHAFT_THICKNESS / 4.0 - 
        //                 max(abs(dot(p, vec2(dir_v.y, -dir_v.x))), // Width
        //                     abs(dot(p, dir_v)) - mag_v + ARROWS_HEAD_LENGTH / 2.0), // Length
        //                 // Arrow head
        //                 min(0.0, dot(v - p, dir_v) - cos(ARROWS_HEAD_ANGLE / 2.0) * length(v - p)) * 2.0 + // Front sides
        //                 min(0.0, dot(p, dir_v) + ARROWS_HEAD_LENGTH - mag_v) ) ); // Back
        // }
        // else
        // {
        //     // V arrow style
        //     return saturate(1.0 + 
        //                     // min(0.0, mag_v - mag_p) * 2.0 + // length
        //                     min(0.0, dot(normalize(v - p), dir_v) - cos(ARROWS_HEAD_ANGLE / 2.0)) * 2.0 * length(v - p) + // head sides
        //                     min(0.0, dot(p, dir_v) + 1.0) + // head back
        //                     min(0.0, cos(ARROWS_HEAD_ANGLE / 2.0) - dot(normalize(v * 0.33 - p), dir_v)) * mag_v * 0.8 ); // cutout
        // }
    } 
    return 0.0;
}

float arrows(vec2 p, vec2 v) 
{ 
    return arrows(p, v, vec2(1.0)); 
}


float sdfCircle(vec2 st, vec2 center) 
{
    return length(st - center) * 2.;
}

float sdfCircle(vec2 st) 
{
    return sdfCircle(st, vec2(.5));
}

vec2 toPos(vec2 uv)
{
    return uv*2.0-1.0;
}

vec2 toUV(vec2 pos)
{
    return pos*0.5+0.5;
}

mat2 rotate2d(float iRadians)
{
    float c = cos(iRadians);
    float s = sin(iRadians);
    return mat2(c, -s, s, c);
}
#define PI 3.1415926535897932384626433832795

float drawArrows(vec2 start, vec2 end, float angle)
{
    // line
    float sdf = sdfLine(uv0, start, end);
    sdf = 1.0-smoothstep(0.0,0.005,sdf);
    // head
    vec2 dir = end - start;
    float scale = smoothstep(0.0, 0.01, length(dir));
    vec2 normDir = normalize(vec2(dir.y, -dir.x));
    vec2 h1 = end+normDir/720.0*12.0;
    vec2 h2 = end-normDir/720.0*12.0;
    h1 = rotate2d(angle)*(h1-end)+end;
    h2 = rotate2d(-angle)*(h2-end)+end;
    float sdf1 = sdfLine(uv0, h1, end);
    float sdf2 = sdfLine(uv0, h2, end);
    sdf1 = 1.0-smoothstep(0.0,0.005,sdf1);
    sdf2 = 1.0-smoothstep(0.0,0.005,sdf2);
    sdf1 *= scale;
    sdf2 *= scale;
    sdf = mix(sdf, sdf1, sdf1);
    sdf = mix(sdf, sdf2, sdf2);
    return sdf;
}

void main()
{
    vec4 resultColor = vec4(0.0);
    vec4 originColor = texture2D(u_InputTex, uv0);

    float progress = mod(u_Time*2.0,1.0);
    vec4 srcColor = texture2D(u_albedo, uv1);
    vec2 p00 = vec2(0.49)*vec2(progress);
    vec4 color = texture2D(u_albedo, vec2(p00.x, 1.0-p00.y));
    vec2 p00_ = color.xy;
    // float a = arrows(p00, p00_);
    // float a = arrows(uv0*2.0-1.0, vec2(0.2));
    // float a = sdfLine(uv0, vec2(0.1), vec2(0.5));
    // a = smoothstep(0.0,0.01,a);
    float a = drawArrows(p00, p00_,PI/4.0);
    vec4 arrowColor = vec4(1.0);
    // 计算位移图
    resultColor = mix(srcColor, arrowColor, a);

    vec4 displacementColor = texture2D(u_InputTex2, uv1);
    vec2 center = vec2(0.0);
    vec2 dir = toPos(uv0);
    float d0 = displacementColor.x;
    float d1 = length(dir)/sqrt(2.0);
    // vec2 offset = normalize(dir)*(d1-d0);
    vec2 offset = d0*normalize(dir)*sqrt(2.0);
    resultColor = texture2D(u_InputTex, toUV(offset));

    // float dis = length(uv0-srcColor.xy);
    // dis = smoothstep(0.1,0.12,dis);
    // resultColor = vec4(vec3(dis), 1.0);

    // 生成形变图，但是有锯齿，需要考虑有距离场模拟，剔除距离误差
    // resultColor = texture2D(u_InputTex, srcColor.xy);

    // generate sdf
    // vec2 uv2 = toPos(uv0);
    // float d = length(uv2)/sqrt(2.0);
    // resultColor = vec4(d,d, d, 1.0);

    // 验证拟合的函数,x:[1,360] y:[0,255]
    // [-6.48e-07	-0.00061079	-0.10632	146.63]    //降函数
    // float y = (-6.480028034863934e-07)*pow(x,3.0)+(-0.0006107910971922776)*pow(x,2.0)+
            //   (-0.1063244224646139)*x+146.6297981180302;     

    // [6.48e-07	-0.0013126	0.80066	-1.8381] // 升函数

    // vec4 coeff = vec4(6.48e-07,	-0.0013126,	0.80066, -1.8381);
    // // test displacement function
    // vec2 uv2 = toPos(uv0);
    // float d = length(uv2)/sqrt(2.0);
    // d*=360.0;
    // float gray = dot(coeff,vec4(d*d*d, d*d, d, 1.0))/255.0;
    // offset = gray*normalize(dir)*sqrt(2.0);
    // if(gray<0.005) offset = uv2;
    // resultColor = texture2D(u_InputTex, toUV(offset));
    
    // test displacement function
    vec2 ratio = vec2(1.0, u_ScreenParams.y/u_ScreenParams.x);
    if(u_ScreenParams.x>u_ScreenParams.y)
    {
        ratio = vec2(u_ScreenParams.x/u_ScreenParams.y, 1.0);
    }
    vec2 uv2 = toPos(uv0);
    uv2 *= ratio;
    dir = uv2;
    float d = length(uv2)/sqrt(2.0);
    // d = min(d, 1.0);
    // d*=360.0;
    d /= u_FovRatio;
    
    float d2 = d*d;
    float d3 = d2*d;
    float d4 = d3*d;
    float d5 = d4*d;
    float d6 = d5*d;
    float d7 = d6*d;
    float gray = (dot(u_HighCoeff,vec4(d7, d6, d5, d4))+
                  dot(u_LowCoeff,vec4(d3, d2, d, 1.0)))/1.0;
    // gray = 1.0/(1.0+5.0*d2+10.0*d4);

    if(d>1.0) 
        gray = u_K*d + u_B;
    offset = gray*normalize(dir)*sqrt(2.0)*u_FovRatio;

    vec2 resPos = offset;
    resPos = uv2-offset;
    resPos /= ratio;
    resultColor = texture2D(u_InputTex, toUV(resPos));
    
    // resultColor = vec4(gray);

    gl_FragColor = resultColor;
}