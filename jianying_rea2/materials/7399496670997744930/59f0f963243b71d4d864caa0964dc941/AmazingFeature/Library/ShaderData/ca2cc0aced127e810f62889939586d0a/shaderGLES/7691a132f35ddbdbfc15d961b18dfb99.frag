precision highp float;
varying highp vec2 uv0;
uniform sampler2D inputTex;
// uniform sampler2D inputTex1;
// uniform sampler2D mattingTex;
// uniform float mask_protect;
void main()
{

    // vec4 mattingColor = texture2D(mattingTex, vec2(uv0.x, 1. - uv0.y));
    vec4 blend = texture2D(inputTex, uv0);
    // gl_FragColor = vec4(mix(blend,ori_input,mattingColor.r).rgb,ori_input.a);
    // gl_FragColor = mix(blend,ori_input,mattingColor.r*mask_protect);
    // gl_FragColor = vec4(blend.rgb*ori_input.a,ori_input.a);
    gl_FragColor = blend;
}
