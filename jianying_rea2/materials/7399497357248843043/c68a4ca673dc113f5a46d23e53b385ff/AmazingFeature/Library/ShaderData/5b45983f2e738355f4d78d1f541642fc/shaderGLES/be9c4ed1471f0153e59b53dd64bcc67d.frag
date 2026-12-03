#version 300 es
precision highp float;
layout(location = 0) out vec4 FragColor;

in highp vec2 uv0;
uniform sampler2D u_mean;
uniform sampler2D u_corr;

void main()
{
    vec4 mean = texture(u_mean, uv0);
    vec4 corr = texture(u_corr, uv0);
    vec4 var = vec4(0.0, 0.0, 0.0, mean.a);
    var.r = corr.r - mean.r * mean.r;
    var.g = corr.g - mean.g * mean.g;
    var.b = corr.b - mean.b * mean.b;

    FragColor = clamp(var, 0.0, 1.0);
}
