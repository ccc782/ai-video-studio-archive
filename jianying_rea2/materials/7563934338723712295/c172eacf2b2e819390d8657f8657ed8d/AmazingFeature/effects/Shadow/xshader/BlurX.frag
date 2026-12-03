precision highp float;
varying highp vec2 uv0;
uniform sampler2D u_albedo;

uniform float RadiusX;
uniform float SigmaX;
uniform float Dx;
uniform float BlurIntensity;


float gaussianWeight(float x, float sigma)
{
    float weight = exp(-0.5 * x * x / (sigma * sigma));
    return weight;
}

float gaussianSimplfy(float dis, float sigma) {
    return 0.39894 * exp(-0.5 * dis) / sigma;
}

float samplingGaussian(sampler2D tex, vec2 uv, float intensity) {
    if (intensity < 0.001)
    {
        return texture2D(tex, uv).a;
    }

    float eps = 0.00001;
    float sumWeight = eps;
    float sumAlpha = 0.0;
    for(float x = -RadiusX; x <= RadiusX + eps; x += Dx) {
        vec2 uv = uv0 + vec2(x, 0.0);
        if (uv.x >= 0.0 && uv.x <= 1.0) {
            float weight = gaussianWeight(x, SigmaX);
            float alpha = texture2D(tex, uv).a;
            sumWeight += weight;
            sumAlpha += alpha * weight;
        }
    }

    return clamp(sumAlpha / sumWeight, 0.0, 1.0);
}


void main()
{
    vec4 resColor = texture2D(u_albedo, uv0);
    float alpha = samplingGaussian(u_albedo, uv0, BlurIntensity);
    gl_FragColor = vec4(resColor.rgb, alpha);
}
