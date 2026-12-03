precision highp float;
varying highp vec2 uv0;
uniform sampler2D blurTex;
uniform sampler2D inputTex;
uniform sampler2D obTex;

uniform float glow_intensity;

uniform vec4 Params;

void main()
{
    vec2 uv1 = uv0;
    vec4 blurCol = texture2D(blurTex, uv1);
    vec4 inputCol = texture2D(inputTex, uv1);

    float grey = dot(blurCol.rgb, vec3(0.299, 0.587, 0.114));


    vec4 res = inputCol + (blurCol * 0.5 + vec4(vec3(grey), blurCol.a) * 0.5) * glow_intensity;

    // res = texture2D(obTex, uv1);

    gl_FragColor = res;
}
