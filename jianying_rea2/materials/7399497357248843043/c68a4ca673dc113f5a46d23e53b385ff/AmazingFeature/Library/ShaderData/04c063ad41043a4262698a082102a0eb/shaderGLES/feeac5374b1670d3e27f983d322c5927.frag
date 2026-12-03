#version 300 es
precision highp float;
layout(location = 0) out vec4 FragColor;

in highp vec2 uv0;
uniform sampler2D u_inputTexture;


vec3 rgb2yuv(vec3 rgb)
{
    vec3 yuv = vec3(
        rgb.r * (0.2126)   + rgb.g * (0.7152)   + rgb.b * (0.0722),
        rgb.r * (-0.1146)  + rgb.g * (-0.3854)  + rgb.b * (0.5),
        rgb.r * (0.5)      + rgb.g * (-0.4542)  + rgb.b * (-0.0458)
        );
    yuv += vec3(0.0, 0.5, 0.5);     // add this offset to make uv between [0, 1]
    return yuv;
}


void main()
{
    vec4 resColor = texture(u_inputTexture, uv0);
    resColor.xyz = rgb2yuv(resColor.rgb);
    FragColor = clamp(resColor, 0.0, 1.0);
}
