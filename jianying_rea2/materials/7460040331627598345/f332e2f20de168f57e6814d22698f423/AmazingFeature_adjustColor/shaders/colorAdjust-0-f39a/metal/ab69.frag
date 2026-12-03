#pragma clang diagnostic ignored "-Wmissing-prototypes"

#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

// Implementation of the GLSL mod() function, which is slightly different than Metal fmod()
template<typename Tx, typename Ty>
inline Tx mod(Tx x, Ty y)
{
    return x - y * floor(x / y);
}

struct buffer_t
{
    int u_enableBlackWhite;
    float u_blackWhiteSlope;
    float u_blackWhiteBias;
    int u_enableBrightness;
    float u_brightnessParam;
    int u_enableHighlight;
    float u_highlightParam;
    float u_highlightBias;
    int u_enableShadow;
    float u_shadowParam;
    float u_shadowBias;
    int u_enableContrast;
    float u_contrastParam;
    float u_contrastPivot;
    int u_enableFade;
    float u_fadeParam;
    int u_enableSaturation;
    float u_saturationParam;
    int u_enableVibrance;
    float u_vibranceParam;
    int u_enableTemperatureTint;
    float3 u_temperatureTintRedVec3;
    float3 u_temperatureTintGreenVec3;
    float3 u_temperatureTintBlueVec3;
    int u_enableLightSensation;
    float u_lightSensationParam;
};

struct main0_out
{
    float4 gl_FragColor [[color(0)]];
};

struct main0_in
{
    float2 uv0 [[user(uv0)]];
};

static inline __attribute__((always_inline))
float3 processOverHighlight(thread float3& dstColor, thread const float3& srcColor, thread const float& xBias, thread const float& yBias, thread const float& slope)
{
    float3 tmpColor = (srcColor * slope) + float3(yBias);
    if (srcColor.x > xBias)
    {
        dstColor.x = tmpColor.x;
    }
    if (srcColor.y > xBias)
    {
        dstColor.y = tmpColor.y;
    }
    if (srcColor.z > xBias)
    {
        dstColor.z = tmpColor.z;
    }
    return dstColor;
}

static inline __attribute__((always_inline))
float3 processUnderShadow(thread float3& dstColor, thread const float3& srcColor, thread const float& xBias, thread const float& yBias, thread const float& slope)
{
    float3 tmpColor = (srcColor * slope) + float3(yBias);
    if (srcColor.x < xBias)
    {
        dstColor.x = tmpColor.x;
    }
    if (srcColor.y < xBias)
    {
        dstColor.y = tmpColor.y;
    }
    if (srcColor.z < xBias)
    {
        dstColor.z = tmpColor.z;
    }
    return dstColor;
}

static inline __attribute__((always_inline))
float adjustHighlight(thread const float& x, thread const float& p, thread const float& bias0)
{
    float res = x;
    if (p > 1.0)
    {
        if (x > bias0)
        {
            res = (x - bias0) + 1.0;
        }
        else
        {
            if (x >= 0.0)
            {
                float t = 1.0 - x;
                float t2 = t * t;
                float t3 = t2 * t;
                res = ((1.0 - pow(t, p)) - ((p - 1.0) * (t2 - t3))) - ((0.032999999821186065673828125 * (1.0 - p)) * x);
            }
        }
    }
    else
    {
        if (x > 1.0)
        {
            res = x + bias0;
        }
        else
        {
            if (x >= 0.0)
            {
                float t_1 = ((-0.9900000095367431640625) * x) + 1.0;
                float t2_1 = t_1 * t_1;
                float t3_1 = t2_1 * t_1;
                res = (x * p) + (((1.0 - pow(t_1, p)) - ((p - 1.0) * (t2_1 - t3_1))) * (1.0 - p));
            }
        }
    }
    return res;
}

static inline __attribute__((always_inline))
float adjustShadow(thread const float& x, thread const float& p, thread const float& bias0)
{
    float res = x;
    if (p < 1.0)
    {
        if (x < 0.0)
        {
            res = x + bias0;
        }
        else
        {
            if (x <= 1.0)
            {
                float t = (0.9900000095367431640625 * x) + 0.00999999977648258209228515625;
                float t2 = t * t;
                float t3 = t2 * t;
                res = (x * p) + ((pow(t, p) + ((p - 1.0) * (t2 - t3))) * (1.0 - p));
            }
        }
    }
    else
    {
        if (x < bias0)
        {
            res = x - bias0;
        }
        else
        {
            if (x <= 1.0)
            {
                float x2 = x * x;
                float x3 = x2 * x;
                res = (pow(x, p) + ((p - 1.0) * (x2 - x3))) + ((0.0350000001490116119384765625 * (1.0 - p)) * (1.0 - x));
            }
        }
    }
    return res;
}

static inline __attribute__((always_inline))
float enchanceContrast(thread const float& x, thread const float& param, thread const float& pivot)
{
    float res = x;
    if (x < pivot)
    {
        res = pivot * pow(x / pivot, param);
        float xBias = pivot * pow(0.001000000047497451305389404296875 / pivot, 1.0 / param);
        float yBias = -xBias;
        if (x < xBias)
        {
            res = x + yBias;
        }
    }
    else
    {
        res = 1.0 - ((1.0 - pivot) * pow((1.0 - x) / (1.0 - pivot), param));
        float xBias_1 = 1.0 - ((1.0 - pivot) * pow(0.001000000047497451305389404296875 / (1.0 - pivot), 1.0 / param));
        float yBias_1 = 1.0 - xBias_1;
        if (x > xBias_1)
        {
            res = x + yBias_1;
        }
    }
    return res;
}

static inline __attribute__((always_inline))
float adjustFade(thread const float& x, thread const float& p)
{
    float res = x;
    if (x < 0.5)
    {
        float s = (-0.819999992847442626953125) * p;
        res = x - (s * pow(0.5 - x, 1.60000002384185791015625));
        if (x < 0.0)
        {
            res = ((1.0 + ((1.60000002384185791015625 * s) * 0.659753978252410888671875)) * x) - (s * 0.3298769891262054443359375);
        }
    }
    else
    {
        float s_1 = (-0.589999973773956298828125) * p;
        res = x + (s_1 * pow(0.5 - x, 2.0));
        if (x > 1.0)
        {
            res = ((1.0 + s_1) * x) - (0.75 * s_1);
        }
    }
    return res;
}

static inline __attribute__((always_inline))
float calcSaturation(thread const float3& color)
{
    float maxVal = fast::max(fast::max(color.x, color.y), color.z);
    float minVal = fast::min(fast::min(color.x, color.y), color.z);
    return maxVal - minVal;
}

static inline __attribute__((always_inline))
float calcDstSaturation(thread float& value, thread const float& sat)
{
    float dstSat = sat;
    value = fast::clamp(value, -100.0, 100.0);
    if (value > 0.0)
    {
        if (sat <= 1.0)
        {
            float factor = 1.15339004993438720703125 / (1.0 + exp((0.011138699948787689208984375 * value) - 1.85153996944427490234375));
            dstSat = 1.0 - pow(1.0 - pow(sat, factor), 1.0 / factor);
        }
    }
    else
    {
        float factor_1 = (((5.6566398143331753090023994445801e-07 * ((value * value) * value)) + (0.00010740500147221609950065612792969 * (value * value))) + (0.011087999679148197174072265625 * value)) + 1.0;
        dstSat = factor_1 * sat;
    }
    return dstSat;
}

static inline __attribute__((always_inline))
float3 rgb_to_hsv(thread const float3& rgb)
{
    float cmax = fast::max(fast::max(rgb.x, rgb.y), rgb.z);
    float cmin = fast::min(fast::min(rgb.x, rgb.y), rgb.z);
    float delta = cmax - cmin;
    float3 hsv = float3(0.0);
    hsv.z = cmax;
    if (cmax > 0.0)
    {
        hsv.y = delta / cmax;
    }
    else
    {
        hsv.y = 0.0;
        return hsv;
    }
    if (delta == 0.0)
    {
        hsv.x = 0.0;
    }
    else
    {
        if (cmax == rgb.x)
        {
            hsv.x = 60.0 * mod((rgb.y - rgb.z) / delta, 6.0);
        }
        else
        {
            if (cmax == rgb.y)
            {
                hsv.x = 60.0 * (((rgb.z - rgb.x) / delta) + 2.0);
            }
            else
            {
                hsv.x = 60.0 * (((rgb.x - rgb.y) / delta) + 4.0);
            }
        }
    }
    if (hsv.x < 0.0)
    {
        hsv.x += 360.0;
    }
    return hsv;
}

static inline __attribute__((always_inline))
float3 hsv_to_rgb(thread const float3& hsv)
{
    float c = hsv.z * hsv.y;
    float x = c * (1.0 - abs(mod(hsv.x / 60.0, 2.0) - 1.0));
    float m = hsv.z - c;
    float3 rgb;
    if (hsv.x < 60.0)
    {
        rgb = float3(c, x, 0.0);
    }
    else
    {
        if (hsv.x < 120.0)
        {
            rgb = float3(x, c, 0.0);
        }
        else
        {
            if (hsv.x < 180.0)
            {
                rgb = float3(0.0, c, x);
            }
            else
            {
                if (hsv.x < 240.0)
                {
                    rgb = float3(0.0, x, c);
                }
                else
                {
                    if (hsv.x < 300.0)
                    {
                        rgb = float3(x, 0.0, c);
                    }
                    else
                    {
                        rgb = float3(c, 0.0, x);
                    }
                }
            }
        }
    }
    return rgb + float3(m);
}

static inline __attribute__((always_inline))
float3 adjustSaturation(thread const float3& rgb, thread const float& adjustParam, thread const float& value)
{
    if (value < 0.0)
    {
        float3 param = rgb;
        float3 hsv = rgb_to_hsv(param);
        hsv.y = fast::clamp(hsv.y * adjustParam, 0.0, 1.0);
        float3 param_1 = hsv;
        return hsv_to_rgb(param_1);
    }
    else
    {
        float3 oriColor_1 = rgb;
        float3 dstColor = float3(0.0);
        float3 baseAdjustVec = float3(0.2085399925708770751953125, 0.702085971832275390625, 0.089373998343944549560546875) * (1.0 - adjustParam);
        float3 adjustVec = baseAdjustVec + float3(adjustParam, 0.0, 0.0);
        dstColor.x = dot(oriColor_1, adjustVec);
        adjustVec = baseAdjustVec + float3(0.0, adjustParam, 0.0);
        dstColor.y = dot(oriColor_1, adjustVec);
        adjustVec = baseAdjustVec + float3(0.0, 0.0, adjustParam);
        dstColor.z = dot(oriColor_1, adjustVec);
        return dstColor;
    }
}

static inline __attribute__((always_inline))
float4 applyLut3D(thread const float4& color, texture2d<float> lutTexture, sampler lutTextureSmplr, thread const float& gridSampleX, thread const float& gridSampleY, thread const float& gridNumX, thread const float& gridNumY)
{
    float gridNum = gridNumX * gridNumY;
    float lutWidth = gridSampleX * gridNumX;
    float lutHeight = gridSampleY * gridNumY;
    float gridSizeX = 1.0 / gridNumX;
    float gridSizeY = 1.0 / gridNumY;
    float blue = color.z * (gridNum - 1.0);
    float2 gridPos = float2(0.0);
    float gridIndex = floor(blue);
    gridPos.y = floor(gridIndex / gridNumX);
    gridPos.x = gridIndex - (gridPos.y * gridNumX);
    float scaleX = (1.0 / gridNumX) - (1.0 / lutWidth);
    float scaleY = (1.0 / gridNumY) - (1.0 / lutHeight);
    float2 texturePos = float2(0.0);
    texturePos.x = ((gridPos.x * gridSizeX) + (0.5 / lutWidth)) + (scaleX * color.x);
    texturePos.y = ((gridPos.y * gridSizeY) + (0.5 / lutHeight)) + (scaleY * color.y);
    float4 color1 = lutTexture.sample(lutTextureSmplr, texturePos);
    gridIndex = ceil(blue);
    gridPos.y = floor(gridIndex / gridNumX);
    gridPos.x = gridIndex - (gridPos.y * gridNumX);
    texturePos.x = ((gridPos.x * gridSizeX) + (0.5 / lutWidth)) + (scaleX * color.x);
    texturePos.y = ((gridPos.y * gridSizeY) + (0.5 / lutHeight)) + (scaleY * color.y);
    float4 color2 = lutTexture.sample(lutTextureSmplr, texturePos);
    float4 resultColor = mix(color1, color2, float4(fract(blue)));
    return resultColor;
}

fragment main0_out main0(main0_in in [[stage_in]], constant buffer_t& buffer, texture2d<float> u_inputTexture [[texture(0)]], texture2d<float> u_lightSensationMinTexture [[texture(1)]], texture2d<float> u_lightSensationMaxTexture [[texture(2)]], sampler u_inputTextureSmplr [[sampler(0)]], sampler u_lightSensationMinTextureSmplr [[sampler(1)]], sampler u_lightSensationMaxTextureSmplr [[sampler(2)]])
{
    main0_out out = {};
    float4 color = u_inputTexture.sample(u_inputTextureSmplr, in.uv0);
    if (buffer.u_enableBlackWhite == 1)
    {
        float4 _916 = color;
        float3 _922 = (_916.xyz * buffer.u_blackWhiteSlope) + float3(buffer.u_blackWhiteBias);
        color.x = _922.x;
        color.y = _922.y;
        color.z = _922.z;
    }
    if (buffer.u_enableBrightness == 1)
    {
        float4 oriColor = color;
        if (buffer.u_brightnessParam > 0.0)
        {
            float p = 1.0 + (buffer.u_brightnessParam * 5.0);
            float4 _946 = color;
            float3 _954 = float3(1.0) - pow(float3(1.0) - _946.xyz, float3(p));
            color.x = _954.x;
            color.y = _954.y;
            color.z = _954.z;
            float yBias = pow(0.001000000047497451305389404296875, 1.0 / p);
            float xBias = 1.0 - yBias;
            float3 param = color.xyz;
            float3 param_1 = oriColor.xyz;
            float param_2 = xBias;
            float param_3 = yBias;
            float param_4 = 1.0;
            float3 _979 = processOverHighlight(param, param_1, param_2, param_3, param_4);
            color.x = _979.x;
            color.y = _979.y;
            color.z = _979.z;
            float3 param_5 = color.xyz;
            float3 param_6 = oriColor.xyz;
            float param_7 = 0.0;
            float param_8 = 0.0;
            float param_9 = 1.0;
            float3 _995 = processUnderShadow(param_5, param_6, param_7, param_8, param_9);
            color.x = _995.x;
            color.y = _995.y;
            color.z = _995.z;
        }
        else
        {
            float p_1 = 1.0 / (1.0 - (buffer.u_brightnessParam * 2.5));
            float4 _1011 = color;
            float4 _1014 = color;
            float3 _1016 = _1014.xyz + (_1011.xyz * (buffer.u_brightnessParam * 0.00999999977648258209228515625));
            color.x = _1016.x;
            color.y = _1016.y;
            color.z = _1016.z;
            float4 _1023 = color;
            float3 _1031 = float3(1.0) - pow(float3(1.0) - _1023.xyz, float3(p_1));
            color.x = _1031.x;
            color.y = _1031.y;
            color.z = _1031.z;
            float yBias_1 = -pow((-buffer.u_brightnessParam) * 0.00999999977648258209228515625, p_1);
            float3 param_10 = color.xyz;
            float3 param_11 = oriColor.xyz;
            float param_12 = 1.0;
            float param_13 = yBias_1;
            float param_14 = 1.0;
            float3 _1055 = processOverHighlight(param_10, param_11, param_12, param_13, param_14);
            color.x = _1055.x;
            color.y = _1055.y;
            color.z = _1055.z;
            float3 param_15 = color.xyz;
            float3 param_16 = oriColor.xyz;
            float param_17 = 0.0;
            float param_18 = 0.0;
            float param_19 = 1.0;
            float3 _1071 = processUnderShadow(param_15, param_16, param_17, param_18, param_19);
            color.x = _1071.x;
            color.y = _1071.y;
            color.z = _1071.z;
        }
    }
    if (buffer.u_enableHighlight == 1)
    {
        float param_20 = color.x;
        float param_21 = buffer.u_highlightParam;
        float param_22 = buffer.u_highlightBias;
        color.x = adjustHighlight(param_20, param_21, param_22);
        float param_23 = color.y;
        float param_24 = buffer.u_highlightParam;
        float param_25 = buffer.u_highlightBias;
        color.y = adjustHighlight(param_23, param_24, param_25);
        float param_26 = color.z;
        float param_27 = buffer.u_highlightParam;
        float param_28 = buffer.u_highlightBias;
        color.z = adjustHighlight(param_26, param_27, param_28);
    }
    if (buffer.u_enableShadow == 1)
    {
        float param_29 = color.x;
        float param_30 = buffer.u_shadowParam;
        float param_31 = buffer.u_shadowBias;
        color.x = adjustShadow(param_29, param_30, param_31);
        float param_32 = color.y;
        float param_33 = buffer.u_shadowParam;
        float param_34 = buffer.u_shadowBias;
        color.y = adjustShadow(param_32, param_33, param_34);
        float param_35 = color.z;
        float param_36 = buffer.u_shadowParam;
        float param_37 = buffer.u_shadowBias;
        color.z = adjustShadow(param_35, param_36, param_37);
    }
    if (buffer.u_enableContrast == 1)
    {
        if (buffer.u_contrastParam <= 1.0)
        {
            float4 _1157 = color;
            float3 _1166 = ((_1157.xyz - float3(buffer.u_contrastPivot)) * buffer.u_contrastParam) + float3(buffer.u_contrastPivot);
            color.x = _1166.x;
            color.y = _1166.y;
            color.z = _1166.z;
        }
        else
        {
            float param_38 = color.x;
            float param_39 = buffer.u_contrastParam;
            float param_40 = buffer.u_contrastPivot;
            color.x = enchanceContrast(param_38, param_39, param_40);
            float param_41 = color.y;
            float param_42 = buffer.u_contrastParam;
            float param_43 = buffer.u_contrastPivot;
            color.y = enchanceContrast(param_41, param_42, param_43);
            float param_44 = color.z;
            float param_45 = buffer.u_contrastParam;
            float param_46 = buffer.u_contrastPivot;
            color.z = enchanceContrast(param_44, param_45, param_46);
        }
    }
    if (buffer.u_enableFade == 1)
    {
        float param_47 = color.x;
        float param_48 = buffer.u_fadeParam;
        color.x = adjustFade(param_47, param_48);
        float param_49 = color.y;
        float param_50 = buffer.u_fadeParam;
        color.y = adjustFade(param_49, param_50);
        float param_51 = color.z;
        float param_52 = buffer.u_fadeParam;
        color.z = adjustFade(param_51, param_52);
    }
    if (buffer.u_enableSaturation == 1)
    {
        float3 oriColor_1 = color.xyz;
        float3 baseAdjustVec = float3(0.2085399925708770751953125, 0.702085971832275390625, 0.089373998343944549560546875) * (1.0 - buffer.u_saturationParam);
        float3 adjustVec = baseAdjustVec + float3(buffer.u_saturationParam, 0.0, 0.0);
        color.x = dot(oriColor_1, adjustVec);
        adjustVec = baseAdjustVec + float3(0.0, buffer.u_saturationParam, 0.0);
        color.y = dot(oriColor_1, adjustVec);
        adjustVec = baseAdjustVec + float3(0.0, 0.0, buffer.u_saturationParam);
        color.z = dot(oriColor_1, adjustVec);
    }
    if (buffer.u_enableVibrance == 1)
    {
        float3 rgb = color.xyz;
        float3 param_53 = rgb;
        float sat = calcSaturation(param_53);
        if (abs(sat) > 9.9999997473787516355514526367188e-06)
        {
            float param_54 = buffer.u_vibranceParam;
            float param_55 = sat;
            float _1294 = calcDstSaturation(param_54, param_55);
            float dstSat = _1294;
            float adjustParam = dstSat / sat;
            float3 param_56 = rgb;
            float param_57 = adjustParam;
            float3 _1303 = adjustSaturation(param_56, param_57, param_54);
            color.x = _1303.x;
            color.y = _1303.y;
            color.z = _1303.z;
        }
    }
    if (buffer.u_enableTemperatureTint == 1)
    {
        float3 rgb_1 = color.xyz;
        color.x = dot(rgb_1, buffer.u_temperatureTintRedVec3);
        color.y = dot(rgb_1, buffer.u_temperatureTintGreenVec3);
        color.z = dot(rgb_1, buffer.u_temperatureTintBlueVec3);
    }
    if (buffer.u_enableLightSensation == 1)
    {
        float4 newColor = color;
        float4 oriColor_2 = color;
        if (buffer.u_lightSensationParam <= 0.0)
        {
            float4 param_58 = color;
            float param_59 = 17.0;
            float param_60 = 17.0;
            float param_61 = 17.0;
            float param_62 = 1.0;
            newColor = applyLut3D(param_58, u_lightSensationMinTexture, u_lightSensationMinTextureSmplr, param_59, param_60, param_61, param_62);
        }
        else
        {
            float4 param_63 = color;
            float param_64 = 17.0;
            float param_65 = 17.0;
            float param_66 = 17.0;
            float param_67 = 1.0;
            newColor = applyLut3D(param_63, u_lightSensationMaxTexture, u_lightSensationMaxTextureSmplr, param_64, param_65, param_66, param_67);
        }
        float4 _1366 = color;
        float3 _1373 = mix(_1366.xyz, newColor.xyz, float3(abs(buffer.u_lightSensationParam)));
        color.x = _1373.x;
        color.y = _1373.y;
        color.z = _1373.z;
        float3 param_68 = color.xyz;
        float3 param_69 = oriColor_2.xyz;
        float param_70 = 1.0;
        float param_71 = 0.0;
        float param_72 = 1.0;
        float3 _1389 = processOverHighlight(param_68, param_69, param_70, param_71, param_72);
        color.x = _1389.x;
        color.y = _1389.y;
        color.z = _1389.z;
        float3 param_73 = color.xyz;
        float3 param_74 = oriColor_2.xyz;
        float param_75 = 0.0;
        float param_76 = 0.0;
        float param_77 = 1.0;
        float3 _1405 = processUnderShadow(param_73, param_74, param_75, param_76, param_77);
        color.x = _1405.x;
        color.y = _1405.y;
        color.z = _1405.z;
    }
    out.gl_FragColor = color;
    return out;
}

