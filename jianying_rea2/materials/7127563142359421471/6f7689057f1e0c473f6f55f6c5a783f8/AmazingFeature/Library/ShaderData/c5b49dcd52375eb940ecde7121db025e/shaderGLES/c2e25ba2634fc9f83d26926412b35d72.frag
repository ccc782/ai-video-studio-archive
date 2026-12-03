precision highp float;

varying vec2 fTexCoord;
uniform sampler2D main1Tex;
uniform sampler2D main2Tex;

uniform float alpha;

void main()
{
    vec2 uv1 = fTexCoord;
    vec4 col1 = texture2D(main1Tex, uv1);
    vec4 col2 = texture2D(main2Tex, uv1);
    vec4 res = mix(col1, col2, alpha);
    gl_FragColor = res;
}