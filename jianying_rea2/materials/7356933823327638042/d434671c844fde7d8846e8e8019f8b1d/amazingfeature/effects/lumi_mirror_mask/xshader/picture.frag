precision highp float;
varying vec2 uv0;
varying vec2 samp;
uniform sampler2D u_albedo;
uniform vec2 u_orient;
uniform float u_scale;
uniform float u_diff;
uniform float u_invert;
void main()
{
    vec2 unitOrient = normalize(u_orient);
    vec2 unitSamp = normalize(samp);
    float alpha = abs(dot(unitOrient, unitSamp)) * length(samp);
    if (u_scale <= 0.0) 
    {
        alpha = 1.0;
    }
    else 
    {
        alpha = clamp(smoothstep(u_scale - 0.005 - u_diff, u_scale + 0.005 + u_diff, alpha), 0.0, 1.0);
    }
    if (u_invert < 1.0)
    {
        alpha = 1.0 - alpha;
    }
    gl_FragColor = texture2D(u_albedo, uv0) * alpha;
}
