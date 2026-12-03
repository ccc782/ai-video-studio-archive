
precision highp float;

uniform sampler2D u_mask1;
uniform sampler2D u_basic;

varying vec2 uv0;
varying vec2 uv1;

uniform float intensity;

vec3 multiply(vec3 base, vec3 blend) {
     return base*blend;
}
void main()
{
    vec4 bgVal = texture2D(u_basic, uv1);
    vec4 meVal = texture2D(u_mask1, uv0) * intensity;
    bgVal.rgb /= bgVal.a + 0.0001;
    meVal.rgb /= meVal.a + 0.0001;

    vec3 color = multiply(bgVal.rgb, meVal.rgb);
    color = mix(bgVal.rgb, color, meVal.a);
    gl_FragColor = vec4(color, 1.0) * bgVal.a;
}












