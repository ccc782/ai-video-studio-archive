precision highp float;
varying highp vec2 uv0;
uniform sampler2D u_inputTexture;
uniform sampler2D u_lightSensationMinTexture;
uniform sampler2D u_lightSensationMaxTexture;
uniform sampler2D u_fadeMaxTexture;

uniform int u_enableTemperatureTint;
uniform int u_enableHighlight;
uniform int u_enableShadow;
uniform int u_enableSaturation;
uniform int u_enableVibrance;
uniform int u_enableBrightness;
uniform int u_enableContrast;
uniform int u_enableBlackWhite;
uniform int u_enableLightSensation;
uniform int u_enableFade;

uniform vec3 u_temperatureTintRedVec3;
uniform vec3 u_temperatureTintGreenVec3;
uniform vec3 u_temperatureTintBlueVec3;
uniform float u_saturationParam;
uniform float u_vibranceParam;
uniform float u_brightnessParam;
uniform float u_contrastParam;
uniform float u_contrastPivot;
uniform float u_highlightParam;
uniform float u_highlightBias;
uniform float u_shadowParam;
uniform float u_shadowBias;
uniform float u_blackWhiteSlope;
uniform float u_blackWhiteBias;
uniform float u_lightSensationParam;
uniform float u_fadeParam;

#define TRUE 1
#define FALSE 0

const float Epsilon = 1e-5;
const vec3 SaturationLuminanceFactor = vec3(0.208540, 0.702086, 0.089374);


float adjustShadow(float x, float p, float bias)
{
    float res = x;
    if (p < 1.) {
        // positive adjustment
        if (x < 0.) {
            res = x + bias;
        } else if (x <= 1.) {
            float t = 0.99 * x + 0.01;
            float t2 = t * t;
            float t3 = t2 * t;
            res = x * p + (pow(t, p) + (p - 1.) * (t2 - t3)) * (1. - p);
        }
    } else {
        // negative adjustment
        if (x < bias) {
            res = x - bias;
        } else if (x <= 1.) {
            float x2 = x * x;
            float x3 = x2 * x;
            res = pow(x, p) + (p - 1.) * (x2 - x3) + 0.035 * (1. - p) * (1. - x);
        }
    }
    return res;
}

float adjustHighlight(float x, float p, float bias)
{
    float res = x;
    if (p > 1.) {
        // positive adjustment
        if (x > bias) {
            res = x - bias + 1.;
        } else if (x >= 0.) {
            float t = 1. - x;
            float t2 = t * t;
            float t3 = t2 * t;
            res = 1. - pow(t, p) - (p - 1.) * (t2 - t3) - 0.033 * (1. - p) * x;
        }
    } else {
        // negative adjustment
        if (x > 1.) {
            res = x + bias;
        } else if (x >= 0.) {
            float t = -0.99 * x + 1.;
            float t2 = t * t;
            float t3 = t2 * t;
            res = x * p + (1. - pow(t, p) - (p - 1.) * (t2 - t3)) * (1. - p);
        }
    }
    return res;
}

float adjustFade(float x, float p)
{
    float res = x;
    if (x < 0.5) {
        float s = -0.82 * p;
        res = x - s * pow(0.5 - x, 1.6);
        if (x < 0.) {
            res = (1. + 1.6 * s * pow(0.5, 0.6)) * x - s * pow(0.5, 1.6);
        }
    } else {
        float s = -0.59 * p;
        res = x + s * pow(0.5 - x, 2.);
        if (x > 1.) {
            res = (1. + s) * x - 0.75 * s;
        }
    }
    return res;
}

float enchanceContrast(float x, float param, float pivot)
{
    float res = x;
    if (x < pivot) {
        res = pivot * pow(x / pivot, param);
        float xBias = pivot * pow(0.001 / pivot, 1. / param);
        float yBias = -xBias;
        if (x < xBias) {
            res = x + yBias;
        }
    } else {
        res = 1. - (1. - pivot) * pow((1. - x) / (1. - pivot), param);
        float xBias = 1. - (1. - pivot) * pow(0.001 / (1. - pivot), 1. / param);
        float yBias = 1. - xBias;
        if (x > xBias) {
            res = x + yBias;
        }
    }
    return res;
}


vec4 applyLut3D(vec4 color, sampler2D lutTexture, float gridSampleX, float gridSampleY, float gridNumX, float gridNumY)
{
    // gridSample and gridNum: for a ordinary 512*512 3D LUT, gridSampleX = gridSampleY = 64, gridNumX = gridNumY = 8

    float gridNum = gridNumX * gridNumY;
    float lutWidth = gridSampleX * gridNumX;
    float lutHeight = gridSampleY * gridNumY;
    float gridSizeX = 1. / gridNumX; // grid size is in uv scale (0, 1)
    float gridSizeY = 1. / gridNumY;

    // 1. find adjacent color grids using blue channel
    // 2. look up (interpolate) red and green values in two grids respectively
    // 3. interoplate color1 and color2 using fract(blue) as weight to get final result

    // get color1
    float blue = color.b * (gridNum - 1.);
    vec2 gridPos = vec2(0.); // gridPos is 2D index for red-green grid, which is integer
    float gridIndex = floor(blue);
    gridPos.y = floor(gridIndex / gridNumX);
    gridPos.x = gridIndex - gridPos.y * gridNumX;
    float scaleX = 1. / gridNumX - 1. / lutWidth;
    float scaleY = 1. / gridNumY - 1. / lutHeight;
    vec2 texturePos = vec2(0.); // texturePos is uv coordinate
    texturePos.x = gridPos.x * gridSizeX + 0.5 / lutWidth + scaleX * color.r;
    texturePos.y = gridPos.y * gridSizeY + 0.5 / lutHeight + scaleY * color.g;
    vec4 color1 = texture2D(lutTexture, texturePos);

    // get color2, the computation of `gridPos` and `texturePos` are exactly the same with preceding code
    gridIndex = ceil(blue);
    gridPos.y = floor(gridIndex / gridNumX);
    gridPos.x = gridIndex - gridPos.y * gridNumX;
    texturePos.x = gridPos.x * gridSizeX + 0.5 / lutWidth + scaleX * color.r;
    texturePos.y = gridPos.y * gridSizeY + 0.5 / lutHeight + scaleY * color.g;
    vec4 color2 = texture2D(lutTexture, texturePos);

    vec4 resultColor = mix(color1, color2, fract(blue));
    return resultColor;
}

float calcSaturation(vec3 color)
{
    float maxVal = max(max(color.r, color.g), color.b);
    float minVal = min(min(color.r, color.g), color.b);
    return maxVal - minVal;
}

vec3 rgb_to_hsv(vec3 rgb) {
    float cmax = max(max(rgb.r, rgb.g), rgb.b);
    float cmin = min(min(rgb.r, rgb.g), rgb.b);
    float delta = cmax - cmin;
    
    vec3 hsv = vec3(0.0);
    hsv.z = cmax; // V = max(R, G, B)
    
    if (cmax > 0.0) {
        hsv.y = delta / cmax; // S = delta / V
    } else {
        hsv.y = 0.0;
        return hsv;
    }
    
    if (delta == 0.0) {
        hsv.x = 0.0;
    } else if (cmax == rgb.r) {
        hsv.x = 60.0 * mod(((rgb.g - rgb.b) / delta), 6.0);
    } else if (cmax == rgb.g) {
        hsv.x = 60.0 * (((rgb.b - rgb.r) / delta) + 2.0);
    } else {
        hsv.x = 60.0 * (((rgb.r - rgb.g) / delta) + 4.0);
    }
    
    if (hsv.x < 0.0) {
        hsv.x += 360.0;
    }
    
    return hsv;
}

vec3 hsv_to_rgb(vec3 hsv) {
    float c = hsv.z * hsv.y;
    float x = c * (1.0 - abs(mod(hsv.x / 60.0, 2.0) - 1.0));
    float m = hsv.z - c;
    
    vec3 rgb;
    
    if (hsv.x < 60.0) {
        rgb = vec3(c, x, 0.0);
    } else if (hsv.x < 120.0) {
        rgb = vec3(x, c, 0.0);
    } else if (hsv.x < 180.0) {
        rgb = vec3(0.0, c, x);
    } else if (hsv.x < 240.0) {
        rgb = vec3(0.0, x, c);
    } else if (hsv.x < 300.0) {
        rgb = vec3(x, 0.0, c);
    } else {
        rgb = vec3(c, 0.0, x);
    }
    
    return rgb + m;
}

float calcDstSaturation(float value, float sat)
{
    float dstSat = sat;
    value = clamp(value, -100.0, 100.0);
    if (value > 0.0)
    {
        if (sat <= 1.0)
        {
            float factor = 1.15339 / (1.0 + exp(0.0111387 * value - 1.85154));
            dstSat = 1.0 - pow(1.0 - pow(sat, factor), 1.0 / factor);
        }
    }
    else
    {
        float factor = 5.65664e-07 * (value * value * value) + 0.000107405 * (value * value) + 0.011088 * value + 1.0;
        dstSat = factor * sat;
    }
    return dstSat;
}

vec3 adjustSaturation(vec3 rgb, float adjustParam, float value)
{
    if (value < 0.0)
    {
        vec3 hsv = rgb_to_hsv(rgb);
        hsv.y = clamp(hsv.y * adjustParam, 0.0, 1.0);
        return hsv_to_rgb(hsv);
    }
    else
    {
        vec3 oriColor = rgb;
        vec3 dstColor = rgb;
        vec3 baseAdjustVec = SaturationLuminanceFactor * (1. - adjustParam);

        vec3 adjustVec = baseAdjustVec + vec3(adjustParam, 0., 0.);
        dstColor.r = dot(oriColor, adjustVec);

        adjustVec = baseAdjustVec + vec3(0., adjustParam, 0.);
        dstColor.g = dot(oriColor, adjustVec);

        adjustVec = baseAdjustVec + vec3(0., 0., adjustParam);
        dstColor.b = dot(oriColor, adjustVec);
        return dstColor;
    }
}

vec3 processOverHighlight(vec3 dstColor, vec3 srcColor, float xBias, float yBias, float slope)
{
    // over highlight range means range of color.rgb > 1.0
    vec3 tmpColor = srcColor * slope + yBias;
    if (srcColor.r > xBias) {
        dstColor.r = tmpColor.r;
    }
    if (srcColor.g > xBias) {
        dstColor.g = tmpColor.g;
    }
    if (srcColor.b > xBias) {
        dstColor.b = tmpColor.b;
    }
    return dstColor;
}


vec3 processUnderShadow(vec3 dstColor, vec3 srcColor, float xBias, float yBias, float slope)
{
    // under shadow range means range of color.rgb < 0.0
    vec3 tmpColor = srcColor * slope + yBias;
    if (srcColor.r < xBias) {
        dstColor.r = tmpColor.r;
    }
    if (srcColor.g < xBias) {
        dstColor.g = tmpColor.g;
    }
    if (srcColor.b < xBias) {
        dstColor.b = tmpColor.b;
    }
    return dstColor;
}

void main()
{
    vec4 color = texture2D(u_inputTexture, uv0);

    if (u_enableBlackWhite == TRUE) {
        color.rgb = u_blackWhiteSlope * color.rgb + u_blackWhiteBias;
    }

    if (u_enableBrightness == TRUE) {
        // the following equation `y = 1 - pow(1 - x, p)` is the result of
        // rotating `y = pow(x, p)` 180 degree around (0.5, 0.5)
        vec4 oriColor = color;
        if (u_brightnessParam > 0.) {
            float p = 1.0 + u_brightnessParam * 5.0;
            color.rgb = 1. - pow(1. - color.rgb, vec3(p));
            
            float yBias = pow(0.001, 1. / p);
            float xBias = 1. - yBias;
            color.rgb = processOverHighlight(color.rgb, oriColor.rgb, xBias, yBias, 1.);
            color.rgb = processUnderShadow(color.rgb, oriColor.rgb, 0., 0., 1.);
        } else {
            float p = 1.0 / (1.0 - u_brightnessParam * 2.5);
            color.rgb += u_brightnessParam * 0.01 * color.rgb; // add a small negative offset when darkening brightness.
            color.rgb = 1. - pow(1. - color.rgb, vec3(p));

            float yBias = -pow(-u_brightnessParam * 0.01, p);
            color.rgb = processOverHighlight(color.rgb, oriColor.rgb, 1., yBias, 1.);
            color.rgb = processUnderShadow(color.rgb, oriColor.rgb, 0., 0., 1.);
        }
    }

    if (u_enableHighlight == TRUE) {
        color.r = adjustHighlight(color.r, u_highlightParam, u_highlightBias);
        color.g = adjustHighlight(color.g, u_highlightParam, u_highlightBias);
        color.b = adjustHighlight(color.b, u_highlightParam, u_highlightBias);
    }

    if (u_enableShadow == TRUE) {
        color.r = adjustShadow(color.r, u_shadowParam, u_shadowBias);
        color.g = adjustShadow(color.g, u_shadowParam, u_shadowBias);
        color.b = adjustShadow(color.b, u_shadowParam, u_shadowBias);
    }

    if (u_enableContrast == TRUE) {
        if (u_contrastParam <= 1.0) {
            color.rgb = u_contrastParam * (color.rgb - u_contrastPivot) + u_contrastPivot;
        } else {
            color.r = enchanceContrast(color.r, u_contrastParam, u_contrastPivot);
            color.g = enchanceContrast(color.g, u_contrastParam, u_contrastPivot);
            color.b = enchanceContrast(color.b, u_contrastParam, u_contrastPivot);
        }
    }

    if (u_enableFade == TRUE) {
        color.r = adjustFade(color.r, u_fadeParam);
        color.g = adjustFade(color.g, u_fadeParam);
        color.b = adjustFade(color.b, u_fadeParam);
    }

    if (u_enableSaturation == TRUE) {
        vec3 oriColor = color.rgb;
        // use a color vector to adjust saturation
        vec3 baseAdjustVec = SaturationLuminanceFactor * (1. - u_saturationParam);

        vec3 adjustVec = baseAdjustVec + vec3(u_saturationParam, 0., 0.);
        color.r = dot(oriColor, adjustVec);

        adjustVec = baseAdjustVec + vec3(0., u_saturationParam, 0.);
        color.g = dot(oriColor, adjustVec);

        adjustVec = baseAdjustVec + vec3(0., 0., u_saturationParam);
        color.b = dot(oriColor, adjustVec);
    }

    if (u_enableVibrance == TRUE) {
        vec3 rgb = color.rgb;
        float sat = calcSaturation(rgb);
        if (abs(sat) > Epsilon)
        {
            float dstSat = calcDstSaturation(u_vibranceParam, sat);
            float adjustParam = dstSat / sat;
            color.rgb = adjustSaturation(rgb, adjustParam, u_vibranceParam);
        }
    }

    if (u_enableTemperatureTint == TRUE) {
        vec3 rgb = color.rgb;
        color.r = dot(rgb, u_temperatureTintRedVec3);
        color.g = dot(rgb, u_temperatureTintGreenVec3);
        color.b = dot(rgb, u_temperatureTintBlueVec3);
    }

    if (u_enableLightSensation == TRUE) {
        vec4 newColor = color;
        vec4 oriColor = color;
        if (u_lightSensationParam <= 0.0) {
            newColor = applyLut3D(color, u_lightSensationMinTexture, 17., 17., 17., 1.);
        } else {
            newColor = applyLut3D(color, u_lightSensationMaxTexture, 17., 17., 17., 1.);
        }
        color.rgb = mix(color.rgb, newColor.rgb, abs(u_lightSensationParam));
        color.rgb = processOverHighlight(color.rgb, oriColor.rgb, 1., 0., 1.);
        color.rgb = processUnderShadow(color.rgb, oriColor.rgb, 0., 0., 1.);
    }

    gl_FragColor = color;
}
