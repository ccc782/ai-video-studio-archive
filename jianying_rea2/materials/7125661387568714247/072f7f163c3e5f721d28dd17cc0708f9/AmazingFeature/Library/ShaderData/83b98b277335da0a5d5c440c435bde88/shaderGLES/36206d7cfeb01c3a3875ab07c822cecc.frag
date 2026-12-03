precision lowp float;
varying highp vec2 uv0;
uniform sampler2D u_blurA3;
varying vec2 v_uv[9];

vec4 texture2Dmirror (sampler2D tex, vec2 uv) {
    uv = mod(uv, 2.0);
    uv = mix(uv, 2.0 - uv, step(vec2(1.0), uv));
    return texture2D(tex, fract(uv));
}
void main()
{
    vec4 sum = vec4(0.0);
	sum += texture2Dmirror(u_blurA3, v_uv[0]) * 0.133571;
	sum += texture2Dmirror(u_blurA3, v_uv[1]) * 0.233308;
	sum += texture2Dmirror(u_blurA3, v_uv[2]) * 0.233308;
	sum += texture2Dmirror(u_blurA3, v_uv[3]) * 0.135928;
	sum += texture2Dmirror(u_blurA3, v_uv[4]) * 0.135928;
	sum += texture2Dmirror(u_blurA3, v_uv[5]) * 0.051383;
	sum += texture2Dmirror(u_blurA3, v_uv[6]) * 0.051383;
	sum += texture2Dmirror(u_blurA3, v_uv[7]) * 0.012595;
	sum += texture2Dmirror(u_blurA3, v_uv[8]) * 0.012595;
	gl_FragColor = sum;
}
