#version 300 es
precision highp float;
layout(location = 0) out vec4 FragColor;

in highp vec2 uv0;
uniform sampler2D u_a;
uniform sampler2D u_b;
uniform sampler2D u_yuv;
uniform sampler2D u_inputTexture;

uniform float Alpha;

vec3 yuv2rgb(vec3 yuv)
{
    yuv -= vec3(0.0, 0.5, 0.5);
    vec3 rgb = vec3(
        yuv.x * (1.0)                       + yuv.z * (1.5478),
        yuv.x * (1.0)  + yuv.y * (-0.1873)  + yuv.z * (-0.4681),
        yuv.x * (1.0)  + yuv.y * (1.8556)
        );
    return rgb;
}


void main()
{
    vec4 a = texture(u_a, uv0);
    vec4 b = texture(u_b, uv0);
    vec4 yuv = texture(u_yuv, uv0);
    yuv.r = a.r * yuv.r + b.r;
    yuv.g = a.g * yuv.g + b.g;
    yuv.b = a.b * yuv.b + b.b;

    vec4 srcColor = texture(u_inputTexture, uv0);
    vec4 resColor = vec4(0.0, 0.0, 0.0, srcColor.a);
    resColor.rgb = yuv2rgb(yuv.xyz);
    
    if (Alpha < 0.99999) {
        resColor.rgb = mix(srcColor.rgb, resColor.rgb, Alpha);
    }

    FragColor = clamp(resColor, 0.0, 1.0);
}
