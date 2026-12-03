#version 300 es
precision highp float;
layout(location = 0) out vec4 FragColor;

in highp vec2 uv0;
uniform sampler2D u_inputTexture;

uniform float RadiusX;
uniform float SigmaX;
uniform float Dx;


float gaussianWeight(float x, float sigma)
{
    float weight = exp(-0.5 * x * x / (sigma * sigma));
    return weight;
}


void main()
{
    float eps = 0.00001;
    vec4 resColor = texture(u_inputTexture, uv0);

    if (RadiusX < eps) {
        FragColor = resColor;
        return;
    }

    float sumWeight = 0.0;
    vec4 sumColor = vec4(0.0, 0.0, 0.0, 0.0);
    highp vec2 uv = uv0;
    for(float x = -RadiusX; x <= RadiusX + eps; x += Dx) {
        uv.x = uv0.x + x;
        if (uv.x >= 0.0 && uv.x <= 1.0) {
            float weight = gaussianWeight(x, SigmaX);
            sumWeight += weight;
            sumColor += texture(u_inputTexture, uv) * weight;
        }
    }
    resColor = sumColor / sumWeight;
    FragColor = clamp(resColor, 0.0, 1.0);
}
