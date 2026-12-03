precision highp float;

varying vec2 uv;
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
uniform sampler2D inputImageTexture16;
uniform vec4 u_ScreenParams;
uniform float frameNums;
uniform float wSum1;
uniform float wSum2;
uniform float wSum;


void main()
{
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
    vec4 color16 = texture2D(inputImageTexture16, uv);

    float w1 = max(frameNums-0.0, 0.0)/wSum1;
    float w2 = max(frameNums-1.0, 0.0)/wSum1;
    float w3 = max(frameNums-2.0, 0.0)/wSum1;
    float w4 = max(frameNums-3.0, 0.0)/wSum1;
    float w5 = max(frameNums-4.0, 0.0)/wSum1;
    float w6 = max(frameNums-5.0, 0.0)/wSum1;
    float w7 = max(frameNums-6.0, 0.0)/wSum1;
    float w8 = max(frameNums-7.0, 0.0)/wSum1;
    float w9 = max(frameNums-8.0, 0.0)/wSum1;
    float w10 = max(frameNums-9.0, 0.0)/wSum1;
    float w11 = max(frameNums-10.0, 0.0)/wSum1;
    float w12 = max(frameNums-11.0, 0.0)/wSum1;
    float w13 = max(frameNums-12.0, 0.0)/wSum1;
    float w14 = max(frameNums-13.0, 0.0)/wSum1;
    float w15 = max(frameNums-14.0, 0.0)/wSum1;
    float w16 = max(frameNums-15.0, 0.0)/wSum1;
    vec4 color = w1 * color1 +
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
                 w15 * color15 +
                 w16 * color16;

    gl_FragColor = color;
}
