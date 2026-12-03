precision highp float;
varying highp vec2 uv0;
uniform sampler2D u_InputTexture;
uniform sampler2D opticalFlow;

// uniform sampler2D noiseTex;
// uniform sampler2D lineTex;
// uniform sampler2D mattingTex;

uniform float u_Angle;
uniform float u_Steps;
uniform float u_Sample;
uniform float u_ExpandFlag;
uniform float u_mirrorEdge;
uniform vec4 u_ScreenParams;
uniform float show;
uniform float people_protect;
uniform vec2 u_flowParams;

vec2 Mirror(vec2 x) { return abs(mod(x-1., 2.)-1.); }

float normpdf(in float x, in float sigma)
{
	return 0.39894*exp(-0.5*x*x/(sigma*sigma))/sigma;
}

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
vec4 gaussianBlur(sampler2D i_InputTex, vec2 i_Uv, vec2 i_Dir)
{
    float sigma = 4.0;

    float weight = normpdf(0.0, sigma);

    vec4 sum            = vec4(0.0);
    vec4 result         = vec4(0.0);
    vec2 unit_uv        = i_Dir * u_Steps; 
    float gamma         = 1.0;
    vec4 curColor       = texture2D(i_InputTex, i_Uv);
    vec4 centerPixel    = pow(curColor, vec4(gamma))*weight;
    float sum_weight    = weight;
    // #ifdef GLOWSAMPLE
    // float s = u_Sample; 
    // for(int i=1;i<=1024;i++) //1-u_Sample，
    for(int i=1;i<=200;i++) //1-u_Sample，
    {
        if (float(i)>u_Sample) break;
        vec2 curRightCoordinate = i_Uv+float(i)*unit_uv;
        vec2 curLeftCoordinate  = i_Uv+float(-i)*unit_uv;
        curRightCoordinate = step(u_mirrorEdge, 0.5)*curRightCoordinate + (1.0-step(u_mirrorEdge, 0.5))*Mirror(curRightCoordinate);
        curLeftCoordinate = step(u_mirrorEdge, 0.5)*curLeftCoordinate + (1.0-step(u_mirrorEdge, 0.5))*Mirror(curLeftCoordinate);
        vec4 rightColor = texture2D(i_InputTex, curRightCoordinate);
        vec4 leftColor = texture2D(i_InputTex, curLeftCoordinate);
        weight = normpdf(float(i) / u_Sample * 15.0, sigma);
        sum+=pow(rightColor, vec4(gamma))*weight;
        sum+=pow(leftColor, vec4(gamma))*weight;
        sum_weight+=weight*2.0;
    }
    
    // #endif
    result = (sum+centerPixel)/sum_weight; 
    result = pow(result, vec4(1.0 / gamma));
    return clamp(result, 0.0, 1.0);
}

// screen
float blendScreen(float base, float blend) {
    return 1.0-((1.0-base)*(1.0-blend));
}
 
vec3 blendScreen(vec3 base, vec3 blend) {
    return vec3(blendScreen(base.r,blend.r),blendScreen(base.g,blend.g),blendScreen(base.b,blend.b));
}

float rgb2grey(vec3 rgbColor){
    return (rgbColor.r*0.299 + rgbColor.g*0.587 + rgbColor.b*0.114);
}


void main()
{
    // float flowScale = 0.1/max(u_ScreenParams.x,0.1/u_ScreenParams.y);
    // float rate = u_ScreenParams.x/u_ScreenParams.y;
    // vec2 u_flowParams = vec2(0.0);
    // float ref_longth = 1280.;
    // if (u_ScreenParams.y > u_ScreenParams.x){
    //     u_flowParams.y = ref_longth;
    //     u_flowParams.x = ref_longth * rate;
    // }
    // else{
    //     u_flowParams.x = ref_longth;
    //     u_flowParams.y = ref_longth / rate;
    // }
    
    vec2 flowScale = vec2(0.1/u_flowParams.x,0.1/u_flowParams.y);


    vec4 flowValue = texture2D(opticalFlow, vec2(uv0.x,1.0-uv0.y)); 
    // flowValue = (flowValue * 255.0 / 10.0 - 15.0);
 
    flowValue.y = -flowValue.y; 

    // flowValue = flowValue *255.0 /10.0 - 15.; 


    flowValue.xy *= flowScale; 


    float flowStrength = abs(flowValue.x) + abs(flowValue.y);
    vec4 InputColor = texture2D(u_InputTexture, uv0);
    // vec4 noiseColor = texture2D(noiseTex, uv0);
    //u_Angle 方向
    // float theta = (u_Angle + (noiseColor.r - .5) * 60.) * 3.1415926 / 180.;
    float theta = (u_Angle + (0. - .5) * 60.) * 3.1415926 / 180.;
    // vec2 ratio = (1.0+u_ExpandFlag*0.4) * 720.0 * u_ScreenParams.xy / min(u_ScreenParams.x, u_ScreenParams.y);
    vec2 ratio =  720.0 * u_ScreenParams.xy / min(u_ScreenParams.x, u_ScreenParams.y);
    // vec2 dir = vec2(cos(theta), sin(theta)) / ratio;
    vec2 dir = flowValue.xy;

    vec4 OutputColor = gaussianBlur(u_InputTexture, uv0, dir);
    // vec4 OutputColor = texture2D(u_InputTexture, uv0);

    // vec4 lineColor = texture2D(u_InputTexture, uv0);
    // color.rgb = vec3(rgb2grey(color.rgb));
    // color.rgb = blendScreen(color.rgb, lineColor.rgb * (1. - mattingColor.r));



    flowValue.xy /= flowScale; 
    flowValue.x = max(flowValue.x,0.0);
    flowValue.y = max(flowValue.y,0.0);
    gl_FragColor =  OutputColor + show*vec4(flowValue.xy,0.0,1.0);
    // gl_FragColor = color + vec4(flowStrength,0.0,0.0,1.0);

    
    // float magnitude = length(flowValue);
    // float angle = atan(-flowValue.y, flowValue.x);

    // vec3 flow_color = vec3(0.0);
    // flow_color.r = angle / (2.0 * 3.14159);  
    // flow_color.g = magnitude/20.; 
    // flow_color.b = 1.0;  
    // gl_FragColor =  vec4(hsv2rgb(flow_color),1.0);


   

}
