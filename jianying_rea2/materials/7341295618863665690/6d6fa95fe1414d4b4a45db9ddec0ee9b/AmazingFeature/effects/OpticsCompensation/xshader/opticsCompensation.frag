precision highp float;
varying highp vec2 uv0;
uniform sampler2D u_inputTexture;

uniform float u_distortParam1;
uniform float u_distortParam2;

uniform int u_inverseLensDistortion;
uniform vec2 u_center;
uniform float u_fovXScale;
uniform float u_fovYScale;

#define FALSE 0
#define TRUE 1


void main()
{
    vec2 uv = uv0 - u_center;

    float x = uv.x * u_fovXScale;
    float y = uv.y * u_fovYScale;
    float r2 = x * x + y * y;
    float r = sqrt(r2);

    float distortFactor = 1.;
    if (u_inverseLensDistortion == FALSE) {
        // barrel distortion
        distortFactor = 1. / (1. - u_distortParam1 * r - u_distortParam2 * r2);
    } else {
        // pincushion distortion
        distortFactor = 1. / (1. + u_distortParam1 * r + u_distortParam2 * r2);
    }

    vec4 resColor = vec4(0.);
    if (distortFactor > 0.) {
        uv.x = uv.x * distortFactor;
        uv.y = uv.y * distortFactor;
        uv += u_center;
        if (uv.x >= 0. && uv.x <= 1.0 && uv.y >= 0. && uv.y <= 1.0) {
            resColor = texture2D(u_inputTexture, uv);
        }
    }

    gl_FragColor = resColor;
}
