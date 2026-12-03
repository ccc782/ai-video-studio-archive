precision highp float;

varying vec2 uv;
uniform sampler2D mergedTexture;
uniform sampler2D inputImageTexture1;
uniform sampler2D inputImageTexture2;
uniform sampler2D inputImageTexture3;
uniform sampler2D inputImageTexture4;
uniform sampler2D inputImageTexture5;
uniform sampler2D inputImageTexture6;
uniform sampler2D inputImageTexture7;
uniform sampler2D inputImageTexture8;
uniform sampler2D inputImageTexture9;
uniform sampler2D inputImageTexture10;
uniform sampler2D inputImageTexture11;
uniform sampler2D inputImageTexture12;
uniform sampler2D inputImageTexture13;
uniform sampler2D inputImageTexture14;
uniform sampler2D inputImageTexture15;
uniform vec4 u_ScreenParams;
uniform float frameNums;
uniform float wSum1;
uniform float wSum2;
uniform float wSum;


void main()
{
    vec4 colorMerged = texture2D(mergedTexture, uv);
    vec4 color1 = texture2D(inputImageTexture1, uv);
    vec4 color2 = texture2D(inputImageTexture2, uv);
    vec4 color3 = texture2D(inputImageTexture3, uv);
    vec4 color4 = texture2D(inputImageTexture4, uv);
    vec4 color5 = texture2D(inputImageTexture5, uv);
    vec4 color6 = texture2D(inputImageTexture6, uv);
    vec4 color7 = texture2D(inputImageTexture7, uv);
    vec4 color8 = texture2D(inputImageTexture8, uv);
    vec4 color9 = texture2D(inputImageTexture9, uv);
    vec4 color10 = texture2D(inputImageTexture10, uv);
    vec4 color11 = texture2D(inputImageTexture11, uv);
    vec4 color12 = texture2D(inputImageTexture12, uv);
    vec4 color13 = texture2D(inputImageTexture13, uv);
    vec4 color14 = texture2D(inputImageTexture14, uv);
    vec4 color15 = texture2D(inputImageTexture15, uv);

    float wMerged = wSum1 / wSum;
    float w1 = max(frameNums-16.0, 0.0)/wSum;
    float w2 = max(frameNums-17.0, 0.0)/wSum;
    float w3 = max(frameNums-18.0, 0.0)/wSum;
    float w4 = max(frameNums-19.0, 0.0)/wSum;
    float w5 = max(frameNums-20.0, 0.0)/wSum;
    float w6 = max(frameNums-21.0, 0.0)/wSum;
    float w7 = max(frameNums-22.0, 0.0)/wSum;
    float w8 = max(frameNums-23.0, 0.0)/wSum;
    float w9 = max(frameNums-24.0, 0.0)/wSum;
    float w10 = max(frameNums-25.0, 0.0)/wSum;
    float w11 = max(frameNums-26.0, 0.0)/wSum;
    float w12 = max(frameNums-27.0, 0.0)/wSum;
    float w13 = max(frameNums-28.0, 0.0)/wSum;
    float w14 = max(frameNums-29.0, 0.0)/wSum;
    float w15 = max(frameNums-30.0, 0.0)/wSum;

    vec4 color = wMerged * colorMerged +
                 w1 * color1 +
                 w2 * color2 +
                 w3 * color3 +
                 w4 * color4 +
                 w5 * color5 +
                 w6 * color6 +
                 w7 * color7 +
                 w8 * color8 +
                 w9 * color9 +
                 w10 * color10 +
                 w11 * color11 +
                 w12 * color12 +
                 w13 * color13 +
                 w14 * color14 +
                 w15 * color15;

    gl_FragColor = color;
    // gl_FragColor = colorMerged;
}
