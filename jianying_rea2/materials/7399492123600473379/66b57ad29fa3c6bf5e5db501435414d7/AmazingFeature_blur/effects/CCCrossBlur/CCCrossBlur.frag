precision highp float;
varying highp vec2 uv0;
uniform sampler2D mainTex;

uniform float progress;

uniform float repeat_edge_pixels;
uniform float transfer_mode;

uniform vec2 radius;

uniform vec4 u_ScreenParams;

vec2 Mirror(vec2 _u){
    return abs(mod(_u-1.,2.)-1.);
}

float gaussianWeight(float dist, float stdDev)
{
    return exp(-dist / (2.0 * stdDev));
}

vec4 gaussianBlur(sampler2D inputTexture, vec2 textureCoordinate, vec2 stepUV, vec2 screenSize)
{
    const int blurRadius = 20;
    // vec4 sumColor       = vec4(0.0);
    // vec4 resultColor    = vec4(0.0);
    // vec2 unitUV         = stepUV/screenSize;//vec2(blurSize/screenSize.x,blurSize/screenSize.y)*1.25;
    vec2 unitUV         = vec2(stepUV.x, stepUV.y*screenSize.x/screenSize.y) / 720.;//vec2(blurSize/screenSize.x,blurSize/screenSize.y)*1.25;
    float stdDev        = 112.0;
    float sumWeight     = gaussianWeight(0.0,stdDev);
    vec4 curColor       = texture2D(inputTexture, textureCoordinate);    
    vec4 sumColor       = curColor*sumWeight;
    //horizontal
    for(int i=1;i<=blurRadius;i++)
    {
        vec2 textureCoordinateA = textureCoordinate+float(i)*unitUV;
        vec2 textureCoordinateB = textureCoordinate+float(-i)*unitUV;
        vec4 colorA = texture2D(inputTexture, Mirror(textureCoordinateA));
        vec4 colorB = texture2D(inputTexture, Mirror(textureCoordinateB));
        float curWeight = gaussianWeight(float(i),stdDev);
        sumColor += colorA*curWeight;
        sumColor += colorB*curWeight;
        sumWeight+= curWeight*2.0;
    }

    vec4 resultColor = sumColor/sumWeight;

    return resultColor;
}

void main()
{
    vec2 uv1 = uv0;
    vec4 res = texture2D(mainTex, uv1);

    vec4 res_v = gaussianBlur(mainTex, uv1, vec2(radius.x,0), u_ScreenParams.xy);
    vec4 res_h = gaussianBlur(mainTex, uv1, vec2(0,radius.y), u_ScreenParams.xy);

    // const int samples = 20;
    // gaussianBlur
    // vec4 sum_h = vec4(0);
    // for(int i=0; i<samples; i++){
    //     vec2 offset = vec2(mix(0., radius.x+0.001, float(i+1)/float(samples)), 0);
    //     offset.x *= u_ScreenParams.x/u_ScreenParams.y;
    //     vec2 u1=vec2(0); Mirror(uv1+offset, u1);
    //     vec2 u2=vec2(0); Mirror(uv1-offset, u2);
    //     sum_h += texture2D(mainTex, u1);
    //     sum_h += texture2D(mainTex, u2);
    // }
    // sum_h /= float(samples*2);

    // vec4 sum_v = vec4(0);
    // for(int i=0; i<samples; i++){
    //     vec2 offset = vec2(0., mix(0., radius.y+0.001, float(i+1)/float(samples)));
    //     vec2 u1=vec2(0); Mirror(uv1+offset, u1);
    //     vec2 u2=vec2(0); Mirror(uv1-offset, u2);
    //     sum_v += texture2D(mainTex, u1);
    //     sum_v += texture2D(mainTex, u2);
    // }
    // sum_v /= float(samples*2);

    // vec4 sum = (sum_h + sum_v) * 0.5;
    // sum.a *= 1.;

    // res = mix(res, sum, sum.a);
    // res = sum;
    res = res_v * 0.5 + res_h * 0.5;

    gl_FragColor = res;
}
