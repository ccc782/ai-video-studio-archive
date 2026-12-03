precision highp float;
varying highp vec2 uv0;
uniform sampler2D _MainTex;


void main()
{
    vec4 seqColor = texture2D(_MainTex, uv0);

    gl_FragColor = seqColor;
}
