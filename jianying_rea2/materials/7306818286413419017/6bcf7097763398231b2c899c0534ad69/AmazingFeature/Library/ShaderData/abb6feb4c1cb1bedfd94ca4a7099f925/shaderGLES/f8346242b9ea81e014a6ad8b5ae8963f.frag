precision highp float;
varying highp vec2 uv0;
uniform sampler2D inputTexture;
uniform sampler2D seqTexture;

void main()
{
    vec4 inputColor = texture2D(inputTexture, uv0);
    vec4 seqColor = texture2D(seqTexture, uv0);
    vec4 resultColor = clamp(vec4((seqColor.rgb ) + (inputColor.rgb * (1.0-seqColor.a) ),1.0 ),0.0, 1.0);

    gl_FragColor = resultColor;
}
