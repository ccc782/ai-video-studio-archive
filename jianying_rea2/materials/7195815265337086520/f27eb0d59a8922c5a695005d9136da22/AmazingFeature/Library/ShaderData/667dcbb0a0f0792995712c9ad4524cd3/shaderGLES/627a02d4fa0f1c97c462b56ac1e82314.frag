precision highp float;
varying highp vec2 uv0;
uniform sampler2D u_RT2;
uniform float u_Angle;
uniform float u_Strength;
uniform vec2 u_ScreenParams;
#define PI 3.1415926
float normpdf(in float x, in float sigma)
{
	return 0.39894*exp(-0.5*x*x/(sigma*sigma))/sigma;
}
vec4 motionBlur(sampler2D i_InputTex, vec2 i_Uv, float i_Strength, vec2 i_Dir)
{
    const int radius = 16;
    float sigma = 4.0;
    // float first = normpdf(0.0, sigma);
    float weight = normpdf(0.0, sigma);
    vec4 baseColor = texture2D(u_RT2, uv0);
    vec4 resColor = baseColor * weight;
    float sumWeight = weight;
    for (int i = 1; i <= 30; ++i)
    {
        if (i > int(i_Strength * 0.25))
            break;
        vec2 uvl = i_Uv - float(i) * i_Dir * 4.0;
        vec2 uvr = i_Uv + float(i) * i_Dir * 4.0;
        weight = normpdf(float(i) / i_Strength * 20.0, sigma);
        vec4 leftColor = texture2D(i_InputTex, uvl) * weight;
        vec4 rightColor = texture2D(i_InputTex, uvr) * weight;
        resColor += leftColor + rightColor;
        sumWeight += 2.0 * weight;
    }
    resColor /= sumWeight;
    return resColor;
}

void main()
{
    float theta = u_Angle * PI / 180.0;
    vec2 ratio = vec2(1080.0) * u_ScreenParams.xy / min(u_ScreenParams.x, u_ScreenParams.y);
    vec2 dir = vec2(-sin(theta), cos(theta)) / ratio.xy;
    vec4 resColor = motionBlur(u_RT2, uv0, u_Strength, dir);
    gl_FragColor = resColor;
}
