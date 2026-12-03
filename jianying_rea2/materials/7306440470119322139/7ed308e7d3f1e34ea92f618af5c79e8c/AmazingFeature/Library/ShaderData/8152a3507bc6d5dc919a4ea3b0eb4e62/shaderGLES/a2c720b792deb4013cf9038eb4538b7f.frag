precision highp float;
varying highp vec2 uv0;

uniform sampler2D inputImageTexture;
uniform vec4 u_ScreenParams;

uniform vec2 PrevScale;
uniform vec2 PrevPosition;
uniform float PrevRotate;
uniform vec2 CurrScale;
uniform vec2 CurrPosition;
uniform float CurrRotate;
uniform float vIntensity;
uniform float vCenter;
uniform float minSamples;
uniform float maxSamples;
uniform vec2 CurrAnchor;
uniform vec2 PrevAnchor;
uniform vec2 offsetPoints[17];
uniform float curveOffset;
uniform float mirrorEdge;

#define kSamplesPerFrame 256.0
#define PI 3.1415926
vec2 Affine(vec2 uv, float theta, vec2 offset, vec2 anchor, vec2 scale)
{
    // offset
    uv -= offset;
    // rotate
    uv -= 0.5;
    uv.y *= u_ScreenParams.y / u_ScreenParams.x;
    float sint = sin(theta);
    float cost = cos(theta);
    mat2 rot = mat2(
        cost, sint,
        -sint, cost
    );
    uv = rot * uv;
    uv.y *= u_ScreenParams.x / u_ScreenParams.y;
    // scale
    uv = uv * (1. / scale);
    uv += 0.5;
    uv += anchor;
    return uv;
}

vec2 Mirror(vec2 x) { return abs(mod(x-1., 2.)-1.); }

vec2 getOffsetPoints(int index)
{
    vec2 res = offsetPoints[16];
    for (int i = 0; i < 17; i++)
    {
        if (index == i)
        {
            res = offsetPoints[i];
            break;
        }
    }
    return res;
}


vec2 interOffset(float k)
{
    float idx = (k+2.0) * 4.0;
    vec2 res = vec2(0.0);
    if (idx < 0.0)
    {
        vec2 a = getOffsetPoints(0);
        vec2 b = getOffsetPoints(1);
        res = a - idx * (a-b);
    }
    else if(idx >= 16.0)
    {
        vec2 a = getOffsetPoints(16);
        vec2 b = getOffsetPoints(15);
        res = a + (idx-16.0) * (a-b);
    }
    else
    {
        float idx_1 = floor(idx);
        float idx_2 = fract(idx);
        vec2 a = getOffsetPoints(int(idx_1));
        vec2 b = getOffsetPoints(int(idx_1+1.0));
        res = mix(a, b, idx_2);
    }

    return res;
}


void main() {
    vec2 currUV = Affine(uv0, CurrRotate * PI / 180.0, CurrPosition, CurrAnchor, CurrScale);
    vec2 PrevUV = Affine(uv0, PrevRotate * PI / 180.0, PrevPosition, PrevAnchor, PrevScale);
    vec2 velocity = (PrevUV-currUV)*vIntensity;
    float distance = length(velocity);
    // float mins = max(minSamples, 2.0);
    // float maxs = max(maxSamples, mins);
    // float samples = floor(mins + (maxs - mins)*smoothstep(0.0, 0.2, distance));
    float samples = max(maxSamples, 2.0);

    vec4 result = vec4(0.0);
    vec2 target = vec2(0.0);
    for (float i = 0.0; i < kSamplesPerFrame; i+=1.0) {
        if (i >= samples) break;
        float rotate = CurrRotate + (PrevRotate - CurrRotate) * (vIntensity * (i / (samples - 1.0)-1.0) - vCenter);
        vec2 offset;
        vec2 anchor;
        if (curveOffset < 0.5)
        {
            offset = CurrPosition + (PrevPosition - CurrPosition) * (vIntensity * (i / (samples - 1.0)-1.0) - vCenter);
        }
        else
        {
            offset = interOffset(vIntensity * (i / (samples - 1.0)-1.0) - vCenter);
        }
        vec2 scale = CurrScale + (PrevScale - CurrScale) * (vIntensity * (i / (samples - 1.0)-1.0) - vCenter);

        anchor = CurrAnchor + (PrevAnchor - CurrAnchor) * (vIntensity * (i / (samples - 1.0)-1.0) - vCenter);
        target = Affine(uv0, rotate * PI / 180.0, offset, anchor, scale);

        target = step(mirrorEdge, 0.5)*target + (1.0-step(mirrorEdge, 0.5))*Mirror(target);
        if (clamp(target, 0.0, 1.0) == target)
        {
            result += texture2D(inputImageTexture, target);
        }
    }
    result = result / (samples);
    // if (result.a > 0.0) result.rgb /= result.a;
    gl_FragColor = result;
}