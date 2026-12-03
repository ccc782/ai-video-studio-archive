precision highp float;

varying vec2 fTexCoord;
uniform sampler2D _MainTex;
uniform sampler2D kiraTex;
uniform sampler2D inputTex;
uniform sampler2D cccTexture;
varying vec2 uv1;
varying vec4 screenPos;
uniform float color;
uniform int blendNum;

float blendScreen(float base,float blend){
    return 1.-((1.-base)*(1.-blend));
}

vec3 blendScreen(vec3 base,vec3 blend){
    return vec3(blendScreen(base.r,blend.r),blendScreen(base.g,blend.g),blendScreen(base.b,blend.b));
}
vec3 blendMultiply(vec3 base, vec3 blend) {
    return base*blend;
}
void main() 
{   
    // vec4 cccColor = texture2D(cccTexture, vec2(color,fTexCoord.y));
    vec2 texuv=screenPos.xy / screenPos.w * 0.5 + 0.5;
    vec4 blendCol = texture2D(_MainTex, fTexCoord);
    vec4 baseCol = texture2D(inputTex, texuv);
    // if (blendNum == 1)
    // blendCol = blendCol.a * cccColor;
    vec4 finalCol1 = vec4(blendMultiply(baseCol.rgb,blendCol.rgb),baseCol.a);
    // vec4 kiraCol = texture2D(kiraTex, fTexCoord);
    // vec4 finalCol = vec4(blendScreen(finalCol1.rgb,kiraCol.rgb),baseCol.a);
    gl_FragColor = finalCol1;
}
