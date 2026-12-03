precision highp float;

uniform sampler2D inputImageTexture;
varying vec2 uv;

uniform int inputWidth;
uniform int inputHeight;

uniform float iTime;
uniform float speed;
uniform float intensity;
#define _DIR 0  //fangxiang
#define _ScanLineJitter_Y 0.2  //xiaoguochengdu
#define _ScanLineJitter_X (1. / float(inputWidth) * 10.)  //pianyichengdu

float randomNoise(float x, float y)
{
	return fract(sin(dot(vec2(x, y), vec2(12.9898, 78.233))) * 43758.5453);
}

vec3 ScanLineJitter(vec2 uv)
{
    #if _DIR
        float jitter = randomNoise(uv.x, floor(iTime/speed)) * 2. - 1.;
    #else
        float jitter = randomNoise(uv.y, floor(iTime/speed)) * 2. - 1.;
    #endif
    
    jitter *= step(_ScanLineJitter_Y, abs(jitter)) * _ScanLineJitter_X;
    
    vec3 col = texture2D(inputImageTexture, fract(uv + vec2(jitter * intensity, 0))).xyz;
    return col;
}


void main()
{
    vec3 col = ScanLineJitter(uv);

    gl_FragColor = vec4(col,1.0);
}
