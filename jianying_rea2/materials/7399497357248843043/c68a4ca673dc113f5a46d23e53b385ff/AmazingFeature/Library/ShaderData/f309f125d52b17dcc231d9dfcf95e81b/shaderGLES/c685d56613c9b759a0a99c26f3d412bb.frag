#version 300 es
precision highp float;
layout(location = 0) out vec4 FragColor;

in highp vec2 uv0;
uniform sampler2D u_albedo;

uniform float Epsilon;

void main()
{
    vec4 var = texture(u_albedo, uv0);
    vec4 a = vec4(0.0, 0.0, 0.0, var.a);
    a.r = var.r / (var.r + Epsilon);
    a.g = var.g / (var.g + Epsilon);
    a.b = var.b / (var.b + Epsilon);

    FragColor = clamp(a, 0.0, 1.0);
}
