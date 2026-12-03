precision highp float;

uniform sampler2D inputImageTexture;
uniform sampler2D inputTexture;
uniform float intensity;

uniform float BRIGHT_SPOT_TRESHOLD; //liangduyuzhi
uniform int CONV_SIDE; //mohuqiangdubuyaochaoguo20 (bigger blur and performance comparation with separable one)
uniform vec2 iResolution;

varying vec2 uv0;

#define BLUR
#define BRIGHT_SPOTS
//#define STARS


vec3 BriSp(vec3 p){
    if(p.x+p.y+p.z>BRIGHT_SPOT_TRESHOLD*3.)
    p=p*(1.+BRIGHT_SPOT_TRESHOLD);
    // p=(1./(1.-p)-1.)*(1.-BRIGHT_SPOT_TRESHOLD);
    // p=clamp(p,0.,1.);
    return p;
}

vec3 color(vec2 n){
    vec4 c=texture2D(inputTexture,n);
    vec3 p=c.rgb/max(0.0001,c.a);
    p=BriSp(p);
    return p;
}

void main()
{
    // vec2 iResolution=vec2(720,1280);
    vec2 uv=vec2(uv0.x,1.0-uv0.y);
    vec2 un=uv * iResolution.xy;

    vec2 u_=vec2(0);
    float n=0.;
    vec3 res=vec3(0);
    // int i = int(CONV_SIDE);
    for(int x=-8;x<=8;x+=2){
        for(int y=-8;y<=8;y+=2){
        	u_=un+vec2(x,y) * intensity*0.5;
            if(distance(u_,un)<=float(CONV_SIDE) * intensity*0.5){
            	u_/=iResolution.xy;
                res+=color(u_);
                n++;
            }
        }
    }
    res/=n;
    gl_FragColor = vec4(res,1.0)*texture2D(inputImageTexture,uv).a;
    // gl_FragColor=texture2D(inputTexture,uv0);
}
// DO_NOT_PATCH_ME