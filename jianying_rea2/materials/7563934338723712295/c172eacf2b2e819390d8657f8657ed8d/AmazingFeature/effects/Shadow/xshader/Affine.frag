precision lowp float;
varying highp vec2 uv0;
uniform sampler2D u_inputTexture;

uniform float Scale;
uniform vec2 Offset;

void main()
{
    float eps = 0.00001;

    // forward formula of affine transform is:
    // x' = s * (x - 0.5) + 0.5 + offsetX
    // y' = s * (y - 0.5) + 0.5 + offsetY

    // compute affine transform to get backward uv coordinates.
    // and border conditions in `if` statement must be designated explicitly, otherwise it will lead to failure of affine.
    vec2 uv = vec2((uv0.x - Offset.x - 0.5) / Scale + 0.5, (uv0.y - Offset.y - 0.5) / Scale + 0.5);
    vec4 resColor = vec4(0.0, 0.0, 0.0, 0.0);
    if (uv.x >= 0.0 && uv.x <= 1.0 && uv.y >= 0.0 && uv.y <= 1.0) {
        resColor = texture2D(u_inputTexture, uv);
    }

    gl_FragColor = clamp(resColor, 0.0, 1.0);
}
