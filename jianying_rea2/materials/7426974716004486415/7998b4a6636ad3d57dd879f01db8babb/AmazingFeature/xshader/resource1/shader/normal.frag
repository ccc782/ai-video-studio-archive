precision highp float;

varying vec2 fTexCoord;
uniform sampler2D main1Tex;
uniform sampler2D main2Tex;
uniform sampler2D blendTexture;
uniform float process;
uniform float block_size;
uniform float block_intensity;
uniform float line_intensity;

uniform float firstClip;
uniform float secondClip;

#define SPEED (18.5)

#define _MaxRGBSplitX (2.)
#define _MaxRGBSplitY (2.)

uniform int inputWidth;
uniform int inputHeight;

#define _ScanLineJitter_Y (sin(3.1415926 * 4. * process)) 
#define _ScanLineJitter_X (1. / float(inputWidth) * line_intensity)

float randomNoise(float x, float y)
{
	return fract(sin(dot(vec2(x, y), vec2(12.9898, 78.233))) * 43758.5453);
}

vec2 ScanLineJitter(vec2 uv)
{
    float jitter = randomNoise(uv.y, process) * 2. - 1.;
    jitter *= step(_ScanLineJitter_Y, abs(jitter)) * _ScanLineJitter_X;
	return fract(uv + vec2(jitter, 0));
}

float randomNoise(vec2 seed)
{
    return fract(sin(dot(seed * floor(process * SPEED), vec2(17.13, 3.71))) * 43758.5453123);
}


float randomNoise(float seed)
{
	return randomNoise(vec2(seed, 1.0));
}

vec4 ImageBlockGlitch_RGB(sampler2D iChannel0, vec2 uv)
{
    vec2 block = vec2(randomNoise(floor(uv * vec2(block_size))));
    float displaceNoise = pow(block.x, 2.0);
	float splitRGBNoise = pow(randomNoise(7.2341), 3.0);
	float offsetX = displaceNoise - splitRGBNoise * _MaxRGBSplitX;
	float offsetY = displaceNoise - splitRGBNoise * _MaxRGBSplitY;

	float noiseX = 0.05 * randomNoise(13.0);
	float noiseY = 0.05 * randomNoise(7.0);
	vec2 offset = vec2(offsetX * noiseX, offsetY * noiseY);
    vec4 col;

    col = texture2D(iChannel0, uv);
    col.g = texture2D(iChannel0, uv + offset * block_intensity).g;
    col.b = texture2D(iChannel0, uv - offset * block_intensity).b;

    // return vec4(block, 0,1);
    // return vec4(uv + offset,0,1);
    return col;
}



void main() 
{
    highp vec2 uv1 = vec2(fTexCoord.x, 1.-fTexCoord.y);
    uv1.y = 1.-uv1.y;
	vec2 uv_blend = uv1;
	vec2 uv2 = uv1;
    uv1 = ScanLineJitter(uv1);

    vec4 res;

    if(process < firstClip){
        res = ImageBlockGlitch_RGB(main1Tex, uv1);
    }else if(process >= firstClip && process < secondClip){
		vec2 screenSize = vec2(float(inputWidth), float(inputHeight));
		vec2 blendSize = vec2(480., 300.);
		uv_blend -= 0.5;
		if(screenSize.x < screenSize.y){
			uv_blend.x *= (screenSize.x/screenSize.y) * (blendSize.x/blendSize.y);
		}else{
			uv_blend.y *= (screenSize.y/screenSize.x) * (blendSize.x/blendSize.y);
		}
		uv_blend += 0.5;
        res = ImageBlockGlitch_RGB(blendTexture, ScanLineJitter(uv_blend));
        // res = texture2D(blendTexture, ScanLineJitter(uv_blend));
    }else{
        res = ImageBlockGlitch_RGB(main2Tex, uv1);
    }

    gl_FragColor = res;

}

// DO_NOT_PATCH_ME