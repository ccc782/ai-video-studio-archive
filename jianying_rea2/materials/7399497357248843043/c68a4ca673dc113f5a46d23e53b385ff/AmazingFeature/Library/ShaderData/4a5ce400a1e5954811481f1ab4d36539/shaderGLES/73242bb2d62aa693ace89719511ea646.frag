#version 300 es
precision highp float;
layout(location = 0) out vec4 FragColor;

in highp vec2 uv0;
uniform sampler2D u_albedo;


uniform float RadiusY;
uniform float Dy;


void main()
{
    float eps = 0.00001;
    vec4 resColor = texture(u_albedo, uv0);

    if (RadiusY < eps) {
        FragColor = resColor;
        return;
    }

    float sumWeight = 0.0;
    vec4 sumColor = vec4(0.0, 0.0, 0.0, 0.0);
    for(float y = -RadiusY; y <= RadiusY + eps; y += Dy) {
        vec2 uv = uv0 + vec2(0.0, y);
        if (uv.y >= 0.0 && uv.y <= 1.0) {
            sumWeight += 1.0;
            sumColor += texture(u_albedo, uv);
        }
    }
    resColor = sumColor / sumWeight;
    FragColor = clamp(resColor, 0.0, 1.0);
}
