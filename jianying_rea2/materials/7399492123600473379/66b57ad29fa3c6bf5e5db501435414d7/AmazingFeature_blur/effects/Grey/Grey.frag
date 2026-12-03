precision highp float;
varying highp vec2 uv0;
uniform sampler2D mainTex;
uniform float threshould;

void main()
{
    
    vec2 uv1 = uv0;
    vec4 res = texture2D(mainTex, uv1);
    float grey = dot(res.rgb, vec3(0.299, 0.587, 0.114));

    // res.rgb = mix(vec3(0), res.rgb, step(threshould, grey));
    res.rgb = step(threshould, res.rgb);
    // res.rgb = vec3(grey);
    // vec4 res = vec4(1,0,0,1);

    gl_FragColor = res;
}
