precision highp float;

uniform sampler2D inputImageTexture;
varying vec2 uv;

uniform float ratio;

uniform int inputWidth;
uniform int inputHeight;

uniform int flag;

uniform vec2 pos;

uniform float diameter;//zhijing

uniform float timek;//[0,1]

uniform float edgeR;

void main()
{
    if(timek<0.02)
        gl_FragColor = vec4(0.);
    else {
        float r = diameter * clamp(0.,1.,timek+0.3) / 2. ;
        float R = r * edgeR;

        float color = smoothstep(
            R*R,        //R
            r*r,        //r
            pow(uv.x*ratio-pos.x*ratio,2.0)+pow(uv.y-pos.y,2.0));
        
        if(flag==1)
            gl_FragColor = vec4(color,0.,0.,1.);
        else 
            gl_FragColor = vec4(0.);
    }


}


// void main(){


//     float color = smoothstep(
//         0.25*0.25,      //R
//         0.2*0.2,        //r
//         pow(uv.x*1.-pos.x*1.,2.0)+pow(uv.y-pos.y,2.0));
    
//     gl_FragColor = vec4(color,0.,0.,1.);
// }