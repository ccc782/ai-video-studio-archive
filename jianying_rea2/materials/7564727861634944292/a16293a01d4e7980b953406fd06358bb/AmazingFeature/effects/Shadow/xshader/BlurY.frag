precision highp float;
varying highp vec2 uv0;
uniform sampler2D u_albedo;
uniform sampler2D u_inputTexture;


uniform float RadiusY;
uniform float SigmaY;
uniform float Dy;

uniform vec3 Color;
uniform float Opacity;

uniform float BlurIntensity;
uniform float Scale;
uniform float Angle;
uniform float Distance;


float gaussianWeight(float x, float sigma)
{
    float weight = exp(-0.5 * x * x / (sigma * sigma));
    return weight;
}


float samplingGaussian(sampler2D tex, vec2 uv, float intensity) {
    if (intensity < 0.001)
    {
        return texture2D(tex, uv).a;
    }

    float eps = 0.00001;
    float sumWeight = eps;
    float sumAlpha = 0.0;
    for(float y = -RadiusY; y <= RadiusY + eps; y += Dy) {
        vec2 uv = uv0 + vec2(0.0, y);
        if (uv.y >= 0.0 && uv.y <= 1.0) {
            float weight = gaussianWeight(y, SigmaY);
            float alpha = texture2D(u_albedo, uv).a;
            sumWeight += weight;
            sumAlpha += alpha * weight;
        }
    }
    return clamp(sumAlpha / sumWeight, 0.0, 1.0);
}


vec3 alphaComposite(vec3 fgColor, vec3 bgColor, float fgAlpha, float bgAlpha)
{
    float resAlpha = fgAlpha + (1.0 - fgAlpha) * bgAlpha;
    vec3 resColor = (fgAlpha * fgColor + (1.0 - fgAlpha) * bgAlpha * bgColor) / (resAlpha + 0.000001);
    return resColor;
}


void main()
{
    float eps = 0.00001;
    vec4 color = texture2D(u_albedo, uv0);
    vec4 resColor = texture2D(u_inputTexture, uv0);
    resColor.rgb /= (resColor.a + 0.000001);

    float blurredAlpha = samplingGaussian(u_albedo, uv0, BlurIntensity);

    // compute shadow
    // for these special cases, do NOT make any change and just return.
    bool isInvisible = BlurIntensity < eps && abs(Scale - 1.0) < eps && Distance < eps && (Angle < eps || abs(Angle - 360.0) < eps);
    if (isInvisible || Opacity < eps) {
        resColor.rgb *= resColor.a;
        gl_FragColor = resColor;
        return;
    }

    resColor.rgb = alphaComposite(resColor.rgb, Color, resColor.a, blurredAlpha);
    resColor.a = clamp(resColor.a + (1.0 - resColor.a) * blurredAlpha * Opacity, 0.0, 1.0);
    resColor.rgb *= resColor.a;

    gl_FragColor = clamp(resColor, 0.0, 1.0);
}