#version 300 es
precision highp float;
layout(location = 0) out vec4 FragColor;

in highp vec2 uv0;
uniform sampler2D u_inputTexture;
uniform sampler2D u_albedo;
uniform sampler2D u_lut;

uniform float RadiusY;
uniform float SigmaY;
uniform float Dy;
uniform float SharpenIntensity;
uniform float Threshold;
uniform float LutIntensity;


float gaussianWeight(float x, float sigma)
{
    float weight = exp(-0.5 * x * x / (sigma * sigma));
    return weight;
}


vec4 lm_take_effect_filter(sampler2D filterTex, vec4 inputColor, float uniAlpha)
{
  highp vec4 textureColor = inputColor;
  highp float blueColor = textureColor.b * 63.;

  highp vec2 quad1;
  quad1.y = floor(floor(blueColor) / 8.);
  quad1.x = floor(blueColor) - (quad1.y * 8.);

  highp vec2 quad2;
  quad2.y = floor(ceil(blueColor) / 8.);
  quad2.x = ceil(blueColor) - (quad2.y * 8.);

  highp vec2 texPos1;
  texPos1.x = (quad1.x * 1. / 8.) + .5 / 512. + ((1. / 8. - 1. / 512.) * textureColor.r);
  texPos1.y = (quad1.y * 1. / 8.) + .5 / 512. + ((1. / 8. - 1. / 512.) * textureColor.g);

  highp vec2 texPos2;
  texPos2.x = (quad2.x * 1. / 8.) + .5 / 512. + ((1. / 8. - 1. / 512.) * textureColor.r);
  texPos2.y = (quad2.y * 1. / 8.) + .5 / 512. + ((1. / 8. - 1. / 512.) * textureColor.g);

  vec4 newColor1 = texture(filterTex, texPos1);
  vec4 newColor2 = texture(filterTex, texPos2);
  vec4 newColor = mix(newColor1, newColor2, fract(blueColor));
  newColor = mix(textureColor, vec4(newColor.rgb, textureColor.w), uniAlpha);

  return newColor;
}


void main()
{
    float eps = 0.00001;
    vec4 resColor = texture(u_inputTexture, uv0);
    vec4 blurColor = texture(u_albedo, uv0);

    if (RadiusY < eps) {
        resColor = lm_take_effect_filter(u_lut, resColor, LutIntensity);
        FragColor = clamp(resColor, 0.0, 1.0);
        return;
    }

    float sumWeight = 0.0;
    vec4 sumColor = vec4(0.0, 0.0, 0.0, 0.0);
    highp vec2 uv = uv0;
    for(float y = -RadiusY; y <= RadiusY + eps; y += Dy) {
        uv.y = uv0.y + y;
        if (uv.y >= 0.0 && uv.y <= 1.0) {
            float weight = gaussianWeight(y, SigmaY);
            sumWeight += weight;
            sumColor += texture(u_albedo, uv) * weight;
        }
    }
    blurColor = sumColor / sumWeight;

    // apply sharpen
    vec4 residual = resColor - blurColor;
    vec4 softMask = smoothstep(eps, Threshold, abs(residual));
    resColor.rgb = resColor.rgb + SharpenIntensity * softMask.rgb * residual.rgb;

    // apply LUT
    resColor = clamp(resColor, 0.0, 1.0);
    resColor = lm_take_effect_filter(u_lut, resColor, LutIntensity);
    FragColor = clamp(resColor, 0.0, 1.0);
}
