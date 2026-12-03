precision highp float;
precision highp int;

uniform mediump int u_lineType;

varying float dist;
varying vec2 fTexCoord;

void main()
{
    gl_FragData[0] = vec4(dist);
    if (u_lineType == 1)
    {
        gl_FragData[0].w = smoothstep(1.0, 0.89999997615814208984375, abs(fTexCoord.x));
    }
    else
    {
        gl_FragData[0].w = smoothstep(0.5, 0.449999988079071044921875, distance(fTexCoord, vec2(0.5)));
    }
}

