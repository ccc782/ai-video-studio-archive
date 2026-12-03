precision highp float;
varying highp vec2 uv0;
uniform sampler2D u_inputTex;
uniform float u_rotation;
uniform float u_rotationAxis;
const float pi = 3.1415926;
vec2 flip_uv(vec2 uv)
{
    vec2 z = abs(mod(uv + 1., 2.) - 1.0);
    return z;
}
mat2 rotate(float angle){
    return mat2(cos(angle), -sin(angle), sin(angle), cos(angle));
}

vec2 getGeometryUV(vec2 nowUV, float rotation, float rotationAxis)
{
    vec2 uv = nowUV-.5;
    float k1 = tan(rotationAxis+pi/2.);
    float k2 = tan(rotationAxis);
    float b2 = uv.y - k2 * uv.x;
    vec2 intersection = vec2(0.);
    intersection.x = b2/(k1-k2);
    intersection.y = intersection.x*k1;
    vec2 nowPoint2Intersection = uv-intersection;
    vec2 newCoordinateSystemNewpoint = rotate(-rotation) * nowPoint2Intersection + intersection + 0.5;
    return newCoordinateSystemNewpoint;
}

void main()
{
    vec2 newUV = flip_uv(getGeometryUV(uv0,u_rotation,u_rotationAxis));
    gl_FragColor = texture2D(u_inputTex, newUV);
}
