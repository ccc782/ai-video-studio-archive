precision highp float;
varying highp vec2 uv0;
uniform sampler2D u_InputTexture;
uniform sampler2D noiseTex;
uniform sampler2D oriTex;
uniform sampler2D mattingTex;
uniform float u_Angle;
uniform float u_Steps;
uniform float u_Sample;
uniform float u_ExpandFlag;
uniform float u_mirrorEdge;
uniform vec4 u_ScreenParams;

float rgb2grey(vec3 rgbColor){
    return (rgbColor.r*0.299 + rgbColor.g*0.587 + rgbColor.b*0.114);
}

vec2 Mirror(vec2 x) { return abs(mod(x-1., 2.)-1.); }

float normpdf(in float x, in float sigma)
{
	return 0.39894*exp(-0.5*x*x/(sigma*sigma))/sigma;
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
    float gray = rgb2grey(curColor.rgb);
    float maxGray = gray;
    vec4 maxColor = curColor;
    vec4 centerPixel    = pow(curColor, vec4(gamma))*weight;
    float sum_weight    = weight;
    float s = u_Sample;
    for(int i=1;i<=1024;i++)
    {
        if (float(i)>u_Sample) break;
        vec2 curLeftCoordinate  = i_Uv+float(-i)*unit_uv;
        curLeftCoordinate = step(u_mirrorEdge, 0.5)*curLeftCoordinate + (1.0-step(u_mirrorEdge, 0.5))*Mirror(curLeftCoordinate);
        vec2 curRightCoordinate  = i_Uv-float(-i)*unit_uv;
        curRightCoordinate = step(u_mirrorEdge, 0.5)*curRightCoordinate + (1.0-step(u_mirrorEdge, 0.5))*Mirror(curRightCoordinate);
        vec4 leftColor = texture2D(i_InputTex, curLeftCoordinate);
        vec4 rightColor = texture2D(i_InputTex, curRightCoordinate);
        float gray = rgb2grey(leftColor.rgb);
        if (gray > maxGray) {
            maxGray = gray;
            maxColor = leftColor;
        }
        gray = rgb2grey(rightColor.rgb);
        if (gray > maxGray) {
            maxGray = gray;
            maxColor = rightColor;
        }
    }
    return maxColor;
}

// screen
float blendScreen(float base, float blend) {
    return 1.0-((1.0-base)*(1.0-blend));
}
 
vec3 blendScreen(vec3 base, vec3 blend) {
    return vec3(blendScreen(base.r,blend.r),blendScreen(base.g,blend.g),blendScreen(base.b,blend.b));
}

void main()
{
    vec4 noiseColor = texture2D(noiseTex, uv0);
    float theta = (u_Angle + (noiseColor.r - .5) * 40.) * 3.1415926 / 180.;
    vec2 ratio = (1.0+u_ExpandFlag*0.4) * 720.0 * u_ScreenParams.xy / min(u_ScreenParams.x, u_ScreenParams.y);
    vec2 dir = vec2(cos(theta), sin(theta)) / ratio;
    vec4 color = gaussianBlur(u_InputTexture, uv0, dir);
    vec4 oriColor = texture2D(oriTex, uv0);
    vec4 mattingColor = texture2D(mattingTex, vec2(uv0.x, 1. - uv0.y));
    color.rgb = blendScreen(oriColor.rgb, color.rgb * (1. - mattingColor.r));
    gl_FragColor = color;
}
