precision highp float;
varying highp vec2 uv0;
uniform sampler2D frontTex;
uniform sampler2D backTex;
uniform sampler2D anjiaoTex;
uniform sampler2D _MainTex;
uniform sampler2D backShadowTex;

uniform float alpha1;
uniform float alpha2;
uniform float shadow_alpha;
uniform float shadow_offset;

uniform vec4 u_ScreenParams;

const float PI = 3.1415926;

float cut(vec2 u) {return step(0.,u.x)*step(u.x,1.)*step(0.,u.y)*step(u.y,1.);}
vec2 mirror(vec2 x) { return abs(mod(x+1., 2.)-1.); }



uniform float u_Intensity;
uniform float u_Alpha;
uniform float u_Offset;
uniform float u_GrayscaleCorrect;
void ExposureLighten(vec4 i_col, float _alpha, out vec4 o_col){

    o_col = pow(i_col, 1./vec4(2.2)) * pow(0.75, -u_Intensity);
    o_col += u_Offset;
    o_col = pow(o_col, vec4(1.0 / u_GrayscaleCorrect));
    o_col = mix(i_col, o_col, _alpha);
    o_col = pow(o_col, vec4(2.2));
}


void main()
{
    vec2 uv1 = uv0;
    vec4 frontCol = texture2D(frontTex, mirror(uv1));

    vec2 uv2 = uv0;
    uv2 -= 0.5;
    uv2 += 0.5;
    vec4 backCol = texture2D(backTex, uv2) * cut(uv2);


    vec2 uvb = vec2(uv2.x-shadow_offset, uv2.y+shadow_offset);

    vec4 backShadowCol = texture2D(backShadowTex, uvb);

    vec2 uv3 = uv0;
    uv3 -= 0.5;
    // uv3 *= 1.6;
    uv3 += 0.5;
    uv3.y = 1.-uv3.y;
    vec4 anjiaoCol = texture2D(anjiaoTex, uv3) * cut(uv3) * alpha1;
    vec4 animCol = texture2D(_MainTex, uv3) * cut(uv3) * alpha2;

    vec4 res = frontCol;
    res = mix(res, backShadowCol, backShadowCol.a * shadow_alpha);
    res = mix(res, backCol, backCol.a);
    res = mix(res, anjiaoCol, anjiaoCol.a);
    res = mix(res, animCol, animCol.a);

    // res = backShadowCol;

    // res = anjiaoCol;

    // res.rgb = pow(res.rgb, 1./vec3(2.2));
    ExposureLighten(res, u_Alpha, res);
    // res = backCol;
    gl_FragColor = res;
}