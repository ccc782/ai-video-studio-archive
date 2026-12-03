#version 300 es
precision highp float;
layout(location = 0) out vec4 FragColor;

in highp vec2 uv0;
uniform sampler2D u_mean;
uniform sampler2D u_a;
 
void main()
{
    vec4 mean = texture(u_mean, uv0);
    vec4 a = texture(u_a, uv0);
    vec4 b = vec4(0.0, 0.0, 0.0, mean.a);
    b.r = mean.r - a.r * mean.r;
    b.g = mean.g - a.g * mean.g;
    b.b = mean.b - a.b * mean.b;

    FragColor = clamp(b, 0.0, 1.0);
}
