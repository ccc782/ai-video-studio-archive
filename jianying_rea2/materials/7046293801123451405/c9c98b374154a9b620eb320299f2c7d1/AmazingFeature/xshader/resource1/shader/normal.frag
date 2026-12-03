precision highp float;

varying vec2 fTexCoord;
uniform sampler2D main1Tex;
uniform sampler2D main2Tex;
uniform sampler2D blendTexture;
uniform float process;
uniform float firstClip;
uniform float secondClip;
uniform float _LinesWidth;  // 0.4-0.8
uniform float _Alpha;  // 0.3-0.

varying vec2 uv;

uniform int inputWidth;
uniform int inputHeight;

#define _Amount (0.4)
#define _Offset (0.65)

float randomNoise(vec2 seed)
{
    return fract(sin(dot(seed, vec2(1.9898, 7.233))) * 43758.5453123);
}

float trunc(float x, float num_levels)
{
    return floor(x * num_levels) / num_levels;
}

vec2 trunc(vec2 x, vec2 num_levels)
{
    return floor(x * num_levels) / num_levels;
}

vec3 rgb2yuv(vec3 rgb)
{
    vec3 yuv;
    yuv.x = dot(rgb, vec3(0.299, 0.587, 0.114));
    yuv.y = dot(rgb, vec3(-0.14713, -0.28886, 0.436));
    yuv.z = dot(rgb, vec3(0.615, -0.51499, -0.10001));
    return yuv;
}
	
vec3 yuv2rgb(vec3 yuv)
{
    vec3 rgb;
    rgb.r = yuv.x + yuv.z * 1.13983;
    rgb.g = yuv.x + dot(vec2(-0.39465, -0.58060), yuv.yz);
    rgb.b = yuv.x + yuv.y * 2.03211;
    return rgb;
}

vec3 LineBlockGlitch(sampler2D mainTex, vec2 uv)
{
    float truncTime = trunc(process, 2.5);
    float uv_trunc = randomNoise(trunc(uv.yy, vec2(8., 8.)) + vec2(100.0 * truncTime));
    
    float uv_randomTrunc = 6. * trunc(process, 22. * uv_trunc);
    
    float blockLine_random = 0.5 * randomNoise(trunc(uv.yy + uv_randomTrunc, vec2(8. * _LinesWidth, 8. * _LinesWidth)));
    blockLine_random += 0.5 * randomNoise(trunc(uv.yy + uv_randomTrunc, vec2(7., 7.)));
    blockLine_random = blockLine_random * 2.0 - 1.0;	
    blockLine_random = sign(blockLine_random) * clamp((abs(blockLine_random) - _Amount) / (0.4), 0., 1.);
    blockLine_random = mix(0., blockLine_random, _Offset);
    
    vec2 uv_blockLine = uv;
    uv_blockLine = clamp(uv_blockLine + vec2(0.1 * blockLine_random, 0.), 0., 1.);
    
    vec3 col = texture2D(mainTex, abs(uv_blockLine)).xyz;
    
    col = rgb2yuv(col);
    col.y /= 2. - 3. * abs(blockLine_random) * clamp(0.5 -  blockLine_random, 0., 1.); //Chrominance
    col.z += 3.25 *  blockLine_random * clamp( blockLine_random - .5, 0., 1.);  //Chroma
    col = yuv2rgb(col);
    
    vec3 ori_col = texture2D(mainTex, uv).xyz;
    return mix(ori_col, col, vec3(_Alpha));
}

void main() 
{
    highp vec2 uv1 = vec2(fTexCoord.x, 1.-fTexCoord.y);

    uv1.y = 1.-uv1.y;

    vec4 res;

    if(process < firstClip){
        res = vec4(LineBlockGlitch(main1Tex, uv1), 1.);
    }else if(process >= firstClip && process < secondClip){
        res = texture2D(blendTexture, uv1);
    }else{
        res = vec4(LineBlockGlitch(main2Tex, uv1), 1.);
    }

    gl_FragColor = res;
    //gl_FragColor = texture2D(main2Tex,uv1);

}

// DO_NOT_PATCH_ME