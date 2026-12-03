precision highp float;
varying vec2 TexCoords;
uniform sampler2D u_inputTexture;
uniform sampler2D u_inputSrcTexture;
uniform float iTime;
uniform float speed;
uniform vec4 u_ScreenParams;

float rand(vec2 p)
{
	float t = floor(iTime * speed * 20.) / 10.;
	return fract(sin(dot(p, vec2(t * 12.9898, t * 78.233))) * 43758.5453);
}

float noise(vec2 uv, float blockiness)
{
	vec2 lv = fract(uv);
	vec2 id = floor(uv);

	float n1 = rand(id);
	float n2 = rand(id + vec2(1, 0));
	float n3 = rand(id + vec2(0, 1));
	float n4 = rand(id + vec2(1, 1));

	vec2 u = smoothstep(0.0, 1.0 + blockiness, lv);

	return mix(mix(n1, n2, u.x), mix(n3, n4, u.x), u.y);
}

float fbm(vec2 uv, int count, float blockiness, float complexity)
{
	float val = 0.0;
	float amp = 0.5;
	int c = count;
	for(int i = 0; i < 48; i++){
		if(i >= c){
			break;
		}
		val += amp * noise(uv, blockiness);
		amp *= 0.5;
		uv *= complexity;
		c--;
	}
	return val;
}

uniform float glitchAmplitude;

// const float glitchAmplitude = 0.2; // increase this
const float glitchNarrowness = 4.0;
const float glitchBlockiness = 2.0;
const float glitchMinimizer = 12.0; // decrease this
void main()
{
	// Normalized pixel coordinates (from 0 to 1)
	vec2 uv = TexCoords;
	vec2 a = vec2(uv.x * (u_ScreenParams.x / u_ScreenParams.y), uv.y);
	vec2 uv2 = vec2(a.x / u_ScreenParams.x, exp(a.y));
	vec2 id = floor(uv * 8.0);
	//id.x /= floor(texture(iChannel0, vec2(id / 8.0)).r * 8.0);

	// Generate shift amplitude
	float shift = glitchAmplitude * pow(fbm(uv2, int(id * 6.), glitchBlockiness, glitchNarrowness), glitchMinimizer);

	// Create a scanline effect
	float scanline = abs(cos(uv.y * 400.));
	scanline = smoothstep(0.0, 2.0, scanline);
	shift = smoothstep(0.00001, 0.2, shift);

	// Apply glitch and RGB shift
	// float colR = texture2D(u_inputTexture, vec2(uv.x + shift, uv.y)).r * (1. - shift) ;
	vec3 f = texture2D(u_inputTexture, vec2(uv.x - shift, uv.y)).rgb * (1. - shift) + rand(id) * shift;
	// float colB = texture2D(u_inputTexture, vec2(uv.x - shift, uv.y)).b * (1. - shift);
	// Mix with the scanline effect
	// vec3 f = vec3(colR, colG, colB) ;

	// Output to screen
	gl_FragColor = vec4(f, 1.0);
	gl_FragColor.a = texture2D(u_inputSrcTexture,TexCoords).a;
}
