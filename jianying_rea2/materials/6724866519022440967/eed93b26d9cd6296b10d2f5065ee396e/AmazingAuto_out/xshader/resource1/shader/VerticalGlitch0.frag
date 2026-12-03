precision highp float;
varying vec2 texCoord;
#define uv0 texCoord


uniform sampler2D inputImageTexture;
uniform sampler2D inputImageTexture2;

uniform float progress;

uniform int inputHeight;
uniform int inputWidth;


void main()
{

  	vec2 p = uv0;
	vec2 resolution = vec2(inputWidth, inputHeight);

	float T = clamp(progress, 0.0, 1.0);

	float S0 = 1.0;
	float S1 = 100.0;
	float S2 = 1.0;

	// 2 segments, 1/2 each
	float Half = 0.5;

	float PixelSize = ( T < Half ) ? mix( S0, S1, T / Half ) : mix( S1, S2, (T-Half) / Half );

	vec2 D = PixelSize / resolution.xy;

	// remap UV from 0...1 to -0.5...+0.5 to make the mosaic pattern converge torwards the image center
	vec2 UV = ( p + vec2( -0.5 ) ) / D;

	// don't forget to remap coords back to 0...1 after ceil()
	vec2 Coord = clamp( D * ( ceil( UV + vec2( -0.5 ) ) ) + vec2( 0.5 ), vec2( 0.0 ), vec2( 1.0 ) );

	vec4 C0 = texture2D( inputImageTexture, Coord );
	vec4 C1 = texture2D( inputImageTexture2, Coord );

	gl_FragColor = mix( C0, C1, T );

}

// DO_NOT_PATCH_ME