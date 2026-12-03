precision highp float;
varying highp vec2 uv0;
uniform sampler2D inputTex;
uniform sampler2D cacheTex;
uniform float blend_instensity;

void main()
{

    
    vec4 src = texture2D(inputTex, uv0);
    vec4 cache = texture2D(cacheTex, uv0);
    
    gl_FragColor = mix(src,cache,blend_instensity);
    // gl_FragColor = src;
}
