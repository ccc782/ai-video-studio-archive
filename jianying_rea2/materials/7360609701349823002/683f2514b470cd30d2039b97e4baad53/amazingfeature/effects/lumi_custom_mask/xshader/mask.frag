precision highp float;
varying vec2 uv0;
uniform sampler2D u_albedo;
uniform sampler2D u_expandMattingmask;
uniform vec2 u_position;
uniform vec2 u_scale;
uniform float u_rotation;
uniform float u_aspect;
uniform float u_diff;
uniform float u_invert;
uniform vec2 u_inputSize;
uniform int u_enableTransformUV;

vec2 rotate(vec2 coord, float angle) {
    return vec2(cos(angle) * coord.x - sin(angle) * coord.y,
                sin(angle) * coord.x + cos(angle) * coord.y);
}

vec2 transformUV(vec2 uv) {
    uv = vec2((uv.x - 0.5) * 2.0 * u_aspect, (uv.y - 0.5) * 2.0);
    uv = vec2(uv.x - u_position.x * u_aspect, uv.y + u_position.y);
    uv = rotate(uv, u_rotation);
    uv = vec2(uv.x / u_scale.x, uv.y / u_scale.y);
    uv = vec2(uv.x * 0.5 / u_aspect + 0.5, uv.y * 0.5 + 0.5);
    return uv;
}

float smoothing_sample_mask(sampler2D tex, vec2 uv, float kernel) {
    if (kernel < 0.001)
    {
        return texture2D(tex, uv).r;
    }
    float factor = max(0.0, kernel * 10.0);
    vec2 smoothStep = vec2(1.0/u_inputSize.x, 1.0/u_inputSize.y);
    float alpha = 0.0;
    float weightSum = 0.0;

    for (int i = -10; i <= 10; i++) {
        for (int j = -10; j <= 10; j++) {
            vec2 offset = vec2(float(i), float(j)) * smoothStep * vec2(factor, factor);
            float uvx = clamp(uv.x + offset.x, 0.0, 1.0);
            float uvy = clamp(uv.y + offset.y, 0.0, 1.0);
            alpha += texture2D(tex, vec2(uvx, uvy)).r;
            weightSum += 1.0;
        }
    }
    return clamp(alpha / weightSum, 0.0, 1.0);
}

void main()
{
    vec4 inputColor = texture2D(u_albedo, uv0);
    vec4 bgColor = vec4(0);
    float alpha = 0.0;
    if(u_enableTransformUV > 0)
    {
        vec2 transformedUV = transformUV(uv0);
        if (transformedUV.x < 1.0 && transformedUV.y < 1.0 && transformedUV.x > 0.0 && transformedUV.y > 0.0)
        {
            alpha = smoothing_sample_mask(u_expandMattingmask, transformedUV, u_diff);
        }
    }
    else
    {
        alpha = smoothing_sample_mask(u_expandMattingmask, uv0, u_diff);
    }

    if (u_invert > 0.0)
    {
        alpha = 1.0 - alpha;
    }
    
    gl_FragColor = mix(bgColor, inputColor, alpha);
    // gl_FragColor = vec4(alpha, 0.0, 0.0, 1.0);
}

