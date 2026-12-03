precision highp float;

uniform sampler2D inputImageTexture;
uniform sampler2D originInput;
varying vec2 uv;

uniform int inputWidth;
uniform int inputHeight;

uniform vec2 pos;
uniform float intensity;
uniform float timek;

vec2 center2scale(vec2 inputUv, vec2 center, float inputScale){
    vec2 tmpUv = inputUv;
    tmpUv.x -= center.x;
    tmpUv.y -= center.y;
    tmpUv = tmpUv * (1./inputScale);
    tmpUv.x += center.x;
    tmpUv.y += center.y;
    return tmpUv;
}

void main()
{
    float k = texture2D(inputImageTexture,uv).r;
    vec4 inputCol = texture2D(originInput, uv);
    vec2 newuv = center2scale(uv,pos, 1.0 + intensity * clamp(0.,1.,timek));//[1,1.5]
    vec2 dir = newuv-uv;
    gl_FragColor = texture2D(originInput,uv+dir*k);
}

// void main(){
//     vec2 center = pos;
//     vec2 dir = center-uv;
//     float dis = length(dir);
//     float atArea = smoothstep(uuu,ddd,dis);
//     gl_FragColor = texture2D(originInput,uv0dir*atArea*0.4);
// }