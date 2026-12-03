precision highp float;
varying vec2 uv0;

uniform sampler2D inputImageTexture;
uniform sampler2D inputImageTextureSmall;

uniform vec4 u_ScreenParams;

#define textureCoordinate uv0
#define uv1 uv0
#define colorTexture inputImageTextureSmall
#define VIDEO inputImageTexture

uniform vec2 touchPoint;
uniform float blurSize; //1~6
uniform float stdDev;   //0~100
uniform float radius;   //<20
uniform float scale;    //1.0

//-2245686806496571605-1144370966246729746-2230862112537050122-7803383449676293555453101094924438132412058234690305489927897504700709964548
float GetLightWeight(vec3 color)
{
    vec3 weight = vec3(0.3,0.59,0.11);
    float light = dot(color,weight);
    return pow(light+0.003,0.30)*10.0;
}


float GaussianKernelGenerator(float dist , float stdDev)
{
    float weight = 10.0*exp(-dist*dist/(stdDev+0.001));
    return weight;
}

void main()
{
    vec2 screenSize = vec2(u_ScreenParams.x,u_ScreenParams.y)/min(u_ScreenParams.y,u_ScreenParams.x)*720.;
    
    //compute distance to center
    vec2 x_y = screenSize/screenSize.x;
    float disToTouchPoint = distance(uv0*x_y,touchPoint*x_y)+0.001;
    float stdDev1 = smoothstep(0.2,1.386,disToTouchPoint)*stdDev+0.01;

    float mGaussianWeight[20];        //default 20
    float mSumWeight    = 0.0; 
    vec3 mSumColor      = vec3(0.0);
    vec3 mResultColor   = vec3(0.0);
    vec2 mUnitUV        = 1.0/screenSize*blurSize;//*LMGetAlpha(uv0);

    for(float j=1.0;j<=5.;j+=1.0)
    {
        for(float i=1.0;i<=5.;i+=1.0)
        {
            float dis = length(vec2(j,i));
            if(dis<=radius)
            {
                // only one time
                float mWeight = GaussianKernelGenerator(dis/scale,stdDev1);


                vec2 curCoord = textureCoordinate+vec2(j,i)*mUnitUV;
                vec3 curColor = texture2D(colorTexture,curCoord).rgb;
                float curWeight = GetLightWeight(curColor)*mWeight;
                mSumColor += curColor*curWeight;
                mSumWeight+= curWeight;

                curCoord = textureCoordinate+vec2(j,-i)*mUnitUV;
                curColor = texture2D(colorTexture,curCoord).rgb;
                curWeight = GetLightWeight(curColor)*mWeight;
                mSumColor += curColor*curWeight;
                mSumWeight+= curWeight;

                curCoord = textureCoordinate+vec2(-j,i)*mUnitUV;
                curColor = texture2D(colorTexture,curCoord).rgb;
                curWeight = GetLightWeight(curColor)*mWeight;
                mSumColor += curColor*curWeight;
                mSumWeight+= curWeight;

                curCoord = textureCoordinate+vec2(-j,-i)*mUnitUV;
                curColor = texture2D(colorTexture,curCoord).rgb;
                curWeight = GetLightWeight(curColor)*mWeight;
                mSumColor += curColor*curWeight;
                mSumWeight+= curWeight;
            }
        }
    }

    for(float j=1.0;j<=5.;j+=1.0)
    {
        float dis = j;
        //only one time
        float mWeight = GaussianKernelGenerator(dis/scale,stdDev1);

        vec2 curCoord = textureCoordinate+vec2(j,0.0)*mUnitUV;
        vec3 curColor = texture2D(colorTexture,curCoord).rgb;
        float curWeight = GetLightWeight(curColor)*mWeight;
        mSumColor += curColor*curWeight;
        mSumWeight+= curWeight;

        curCoord = textureCoordinate+vec2(-j,0.0)*mUnitUV;
        curColor = texture2D(colorTexture,curCoord).rgb;
        curWeight = GetLightWeight(curColor)*mWeight;
        mSumColor += curColor*curWeight;
        mSumWeight+= curWeight;

        curCoord = textureCoordinate+vec2(0.0,j)*mUnitUV;
        curColor = texture2D(colorTexture,curCoord).rgb;
        curWeight = GetLightWeight(curColor)*mWeight;
        mSumColor += curColor*curWeight;
        mSumWeight+= curWeight;

        curCoord = textureCoordinate+vec2(0.0,-j)*mUnitUV;
        curColor = texture2D(colorTexture,curCoord).rgb;
        curWeight = GetLightWeight(curColor)*mWeight;
        mSumColor += curColor*curWeight;
        mSumWeight+= curWeight;
    }


    vec3 curColor = texture2D(colorTexture,textureCoordinate).rgb;
    float mWeight = GaussianKernelGenerator(0.0,stdDev1)*GetLightWeight(curColor);
    mSumColor += curColor*mWeight;
    mSumWeight += mWeight;

    mResultColor = mSumColor/mSumWeight;

    curColor = texture2D(VIDEO,textureCoordinate).rgb;
    mResultColor = mix(curColor,mResultColor,smoothstep(0.2,0.3,disToTouchPoint));
    
    vec4 resultColor = vec4(mResultColor,texture2D(VIDEO,textureCoordinate).a);
    // resultColor.a = 1.0;
    gl_FragColor = resultColor;
}