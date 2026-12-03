precision highp float;
varying highp vec2 uv0;
uniform sampler2D u_InputTexture;
uniform sampler2D u_MaskTexture;
uniform int u_MatteMode;
uniform vec4 u_ScreenParams;

float getLuminosity(vec3 color)
{
    return dot(color, vec3(0.299, 0.587, 0.114));
}

void main()
{
    vec4 inputColor = texture2D(u_InputTexture, uv0);

    vec2 uv2 = uv0; 
    if (u_ScreenParams.y >= u_ScreenParams.x)
    {
        uv2.x -= 0.5;
        uv2.x = uv2.x * (u_ScreenParams.x / u_ScreenParams.y);
        uv2.x += 0.5;
    }
    else 
    {       
        uv2.y -= 0.5;
        uv2.y = uv2.y * (u_ScreenParams.y / u_ScreenParams.x);
        uv2.y += 0.5;
    }
    vec4 maskColor = texture2D(u_MaskTexture, uv2);

    float factor = maskColor.a;
    if (u_MatteMode == 1)
    {
        factor = getLuminosity(maskColor.rgb);
    }
    else if (u_MatteMode == 2)
    {
        factor = 1.0 - maskColor.a;
    }
    else if (u_MatteMode == 3)
    {
        factor = 1.0 - getLuminosity(maskColor.rgb);
    }

    gl_FragColor = inputColor*factor;
}
