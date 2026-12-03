precision highp float;
varying vec2 uv0;
varying vec2 samp;
uniform sampler2D u_albedo;
uniform vec2 u_orient;
uniform float u_diff;
uniform float u_invert;
void main()
{
    vec2 unitOrient = normalize(u_orient);
    vec2 unitSamp = normalize(samp);
    float alpha = dot(unitOrient, unitSamp) * length(samp);
    alpha = clamp(smoothstep(-0.005 - u_diff, 0.005 + u_diff, alpha), 0.0, 1.0);
    if (u_invert > 0.0)
    {
        alpha = 1.0 - alpha;
    }
    gl_FragColor = texture2D(u_albedo, uv0) * alpha;
}
