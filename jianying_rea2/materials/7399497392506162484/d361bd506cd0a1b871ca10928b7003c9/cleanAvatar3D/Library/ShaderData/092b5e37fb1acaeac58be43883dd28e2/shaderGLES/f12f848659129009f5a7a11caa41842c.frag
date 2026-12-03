precision highp float;
varying vec2 uv0;
uniform int inputType;
uniform sampler2D inputImageTexture;
uniform sampler2D oriTexture;

// shunjianmohu
uniform int imageWidth;
uniform int imageHeight;
uniform int blurRadius;
uniform vec2 blurStep;

uniform highp float uScanLineJitter_x; // line length
uniform highp float uScanLineJitter_y; // line density
uniform highp float uColorDrift_x; // 
uniform highp float uColorDrift_y; // 
uniform float uHorizontalShake;
uniform float uTimeStamp; 


float gaussianWeight(float dist, float stdDev)
{
    return exp(-dist / (2.0 * stdDev));
}

vec4 gaussianBlur(sampler2D inputTexture, vec2 textureCoordinate, int radius, vec2 stepUV, vec2 screenSize)
{
    // vec4 sumColor       = vec4(0.0);
    // vec4 resultColor    = vec4(0.0);
    vec2 unitUV         = stepUV/screenSize;//vec2(blurSize/screenSize.x,blurSize/screenSize.y)*1.25;
    float stdDev        = 112.0;
    float sumWeight     = gaussianWeight(0.0,stdDev);
    vec4 curColor       = texture2D(inputTexture, textureCoordinate); 

    // curColor.a = texture2D(inputImageTexture,textureCoordinate).b;
    
    vec4 sumColor       = curColor*sumWeight;
    //horizontal
    for(int i=1;i<=blurRadius;i++)
    {
        vec2 textureCoordinateA = textureCoordinate+float(i)*unitUV;
        vec2 textureCoordinateB = textureCoordinate+float(-i)*unitUV;
        vec4 colorA = texture2D(inputTexture,textureCoordinateA);
        vec4 colorB = texture2D(inputTexture,textureCoordinateB);

        // colorA.a = texture2D(inputImageTexture,textureCoordinateA).b;
        // colorB.a = texture2D(inputImageTexture,textureCoordinateB).b;

        float curWeight = gaussianWeight(float(i),stdDev);
        sumColor += colorA*curWeight;
        sumColor += colorB*curWeight;
        sumWeight+= curWeight*2.0;
    }
    
    vec4 resultColor = sumColor/sumWeight;

    return resultColor;
}

float nrand(float x, float y)
{
    return fract(sin(dot(vec2(x, y), vec2(12.9898, 78.233))) * 43758.5453);
}

vec2 lm_compute_burr_uv()
{
    vec2 uVerticalJump = vec2(0.0,0.0); // (amount, time)
    vec2 textureCoordinate = uv0;
    float u = textureCoordinate.x;
    float v = textureCoordinate.y;

    float jitter = nrand(v, uTimeStamp) * 2.0 - 1.0;
    jitter *= step(uScanLineJitter_y, abs(jitter)) * uScanLineJitter_x;
    float jump = mix(v, fract(v + uVerticalJump.y), uVerticalJump.x);
    float shake = (nrand(uTimeStamp, 2.0) - 0.5) * uHorizontalShake;
    
    // Color drift
    float drift = sin(jump + uColorDrift_y) * uColorDrift_x;
    
    float new_u1 = clamp(u + jitter + shake,0.0,0.99990);   // if set 1, maybe out of bounds
    float new_u2 = clamp(u + jitter + shake+drift,0.0,0.9999);
    
    vec2 res_uv = vec2(new_u1,jump);
    res_uv = mix(uv0,res_uv,0.2);
    return res_uv;
}

// linghunchuqiao
uniform lowp float mixturePercent;
uniform highp float scalePercent;

// shanhei
uniform float shanheiValue;

void main() {
    vec4 baseColor = texture2D(inputImageTexture, uv0);
    vec4 oriColor = texture2D(oriTexture, uv0);

    vec4 resultColor = vec4(0.0);
    if(inputType == 2)
    {
        vec2 screenSize = vec2(imageWidth,imageHeight);
        vec4 curColor = texture2D(inputImageTexture,uv0);
        vec4 resultColor = curColor;

        vec2 new_uv = lm_compute_burr_uv();//uv0;//curColor.rg;

        resultColor = gaussianBlur(inputImageTexture,  new_uv, blurRadius, blurStep, screenSize);

        gl_FragColor = resultColor;
    }
    else if(inputType == 3)
    {
        highp vec2 textureCoordinateToUse = uv0;
        highp vec2 center = vec2(0.5, 0.5);
        textureCoordinateToUse -= center;
        textureCoordinateToUse = textureCoordinateToUse / scalePercent;
        textureCoordinateToUse += center;
        lowp vec4 textureColor2 = texture2D(oriTexture, textureCoordinateToUse);
        gl_FragColor = mix(baseColor, textureColor2, mixturePercent);
    }
    else if(inputType == 4)
    {
        if(shanheiValue > 0.5)
        {
            gl_FragColor = vec4(vec3(0.), 1.);
        }
        else
        {
            gl_FragColor = baseColor;
        }
    }
    else
    {
        gl_FragColor = baseColor;
    }
    gl_FragColor.a = oriColor.a;
}
