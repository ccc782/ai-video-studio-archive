precision highp float;
varying vec2 uv0;
varying vec2 sampIn;
uniform sampler2D u_albedo;
uniform float u_aspect;
uniform float u_circleRadiusTL;
uniform float u_circleRadiusTR;
uniform float u_circleRadiusBR;
uniform float u_circleRadiusBL;

void main()
{
    vec4 texColor = texture2D(u_albedo, uv0);
    
    vec2 samp = abs(sampIn);
    float alpha = 1.0;
    
    float halfWidth = u_aspect;
    float halfHeight = 1.0;
    
    bool isLeft = sampIn.x < 0.0;
    bool isTop = sampIn.y > 0.0;
    
    float currentRadius = 0.0;
    if (isLeft && isTop) {
        currentRadius = u_circleRadiusTL;
    } else if (!isLeft && isTop) {
        currentRadius = u_circleRadiusTR;
    } else if (!isLeft && !isTop) {
        currentRadius = u_circleRadiusBR;
    } else {
        currentRadius = u_circleRadiusBL;
    }
    
    if (currentRadius <= 0.0) {
        if (samp.x <= halfWidth && samp.y <= halfHeight) {
            alpha = 1.0;
        } else {
            alpha = 0.0;
        }
    } else {
        float cornerX = halfWidth - currentRadius;
        float cornerY = halfHeight - currentRadius;
        
        if (samp.x <= cornerX) {
            if (samp.y <= halfHeight) {
                alpha = 1.0;
            } else {
                alpha = 0.0;
            }
        } else if (samp.y <= cornerY) {
            if (samp.x <= halfWidth) {
                alpha = 1.0;
            } else {
                alpha = 0.0;
            }
        } else {
            if (samp.x <= halfWidth && samp.y <= halfHeight) {
                vec2 cornerCenter = vec2(cornerX, cornerY);
                float dist = distance(samp, cornerCenter);
                alpha = 1.0 - smoothstep(currentRadius - 0.002, currentRadius + 0.002, dist);
            } else {
                alpha = 0.0;
            }
        }
    }
    
    gl_FragColor = texColor * alpha;
    // gl_FragColor = vec4(1.0, 0.0, 0.0, 1.0);
}
