#version 300 es
precision highp float;
layout(location = 0) out vec4 FragColor;

in highp vec2 uv0;
uniform sampler2D u_albedo;


uniform float RadiusX;
uniform float Dx;
uniform int Exponent;


void main()
{
    float eps = 0.00001;
    vec4 resColor = texture(u_albedo, uv0);

    if (RadiusX < eps) {
        FragColor = resColor;
        return;
    }

    float sumWeight = 0.0;
    vec4 sumColor = vec4(0.0, 0.0, 0.0, 0.0);
    if (Exponent == 2) {
        for(float x = -RadiusX; x <= RadiusX + eps; x += Dx) {
            vec2 uv = uv0 + vec2(x, 0.0);
            if (uv.x >= 0.0 && uv.x <= 1.0) {
                vec4 color = texture(u_albedo, uv);
                sumWeight += 1.0;
                sumColor.r += color.r * color.r;
                sumColor.g += color.g * color.g;
                sumColor.b += color.b * color.b;
                sumColor.a += color.a;
            }
        }
    } else {
        for(float x = -RadiusX; x <= RadiusX + eps; x += Dx) {
            vec2 uv = uv0 + vec2(x, 0.0);
            if (uv.x >= 0.0 && uv.x <= 1.0) {
                sumWeight += 1.0;
                sumColor += texture(u_albedo, uv);
            }
        }
    }
    
    resColor = sumColor / sumWeight;
    FragColor = clamp(resColor, 0.0, 1.0);
}
