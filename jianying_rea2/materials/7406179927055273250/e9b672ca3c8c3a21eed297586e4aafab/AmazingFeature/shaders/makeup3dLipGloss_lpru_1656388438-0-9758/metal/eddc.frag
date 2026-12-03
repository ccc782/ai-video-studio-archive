#pragma clang diagnostic ignored "-Wmissing-prototypes"

#include <metal_stdlib>
using namespace metal;

#ifdef AE_BASECOLOR_ENABLE
#undef AE_EMISSIVE     // sampler2D limit
#endif

// Input struct for varyings
struct main0_in {
    float3 pos0 [[user(locn0)]];
    float2 uv0 [[user(locn1)]];
    float2 uv1 [[user(locn2)]];
    float3 normal0 [[user(locn3)]];
#ifdef AE_FACESEG_ENABLE
    float2 faceUV [[user(locn4)]];
#endif
#ifdef AE_TEETHSEG_ENABLE
    float2 teethUV [[user(locn5)]];
#endif
};

struct main0_out
{
    float4 gl_FragColor [[color(0)]];
};

// Uniforms grouped into a struct
struct buffer_t {
    float3 u_WorldSpaceCameraPos;
    float uRoughness;
    float uMetallic;
    float uOpacity;
    float4 uAlbedoColor;
#ifdef AE_NORMALTEX_ENABLE
    float uNormalIntensity;
#endif
    float4x4 uModel;
#ifdef AE_LIGHT_ENABLE
#ifdef AE_LIGHT_1_ENABLE
    float4 uLight1Color;
    float3 uLight1Dir;
    float4x4 uLight1Rotate;
#endif
#ifdef AE_LIGHT_2_ENABLE
    float4 uLight2Color;
    float3 uLight2Dir;
    float4x4 uLight2Rotate;
#endif
#ifdef AE_LIGHT_3_ENABLE
    float4 uLight3Color;
    float3 uLight3Dir;
    float4x4 uLight3Rotate;
#endif
#ifdef AE_LIGHT_4_ENABLE
    float4 uLight4Color;
    float3 uLight4Dir;
    float4x4 uLight4Rotate;
#endif
#endif

#ifdef AE_EMISSIVE
    float4 uEmissiveColor;
#endif

#ifdef AE_ENVIROMENT_ENABLE
    float uRotation;
    float uEnvExposure;
    float uEnviromentNormalInt;
    float uEnvRotate;
#ifdef AE_ENVIROMENT_EXTRA
    float uRotation2;
    float uEnvExposure2;
    float uEnviromentNormalInt2;
    float uEnvRotate2;
#endif
#endif

#ifdef AE_BASECOLOR_ENABLE
    float4 uBaseColor;
#endif

#ifdef AE_FACESEG_ENABLE
    float uFaceSegDetected;
#endif

#ifdef AE_TEETHSEG_ENABLE
    float uTeethSegDetected;
#endif
};

// Note: The 'TextureFromFBO' function from the original shader is not used.
// Its logic is instead applied directly in the 'fragmentMain' function
// to handle the `srcColor` retrieval via framebuffer fetch or texture sample.

constant float fresnelPow = 5.0;
constant float PI = 3.141592653;
constant float F0Base = 0.04;

// blend----------------------------------------------------------------------------------------------
#if defined(AE_BLENDMODE_SCREEN) || defined(AE_BASE_BLENDMODE_SCREEN) || defined(AE_ENV_BLENDMODE_SCREEN)
float3 BlendScreen(float3 base, float3 blend)
{
    return (1.0 - ((1.0 - base) * (1.0 - blend)));
}

float3 BlendScreen(float3 base, float3 blend, float opacity)
{
    return (BlendScreen(base, blend) * opacity + base * (1.0 - opacity));
}
#endif

#if defined(AE_BLENDMODE_ADD) || defined(AE_BASE_BLENDMODE_ADD) || defined(AE_ENV_BLENDMODE_ADD)
float3 BlendAdd(float3 base, float3 blend)
{
    return min(base + blend, float3(1.0));
}

float3 BlendAdd(float3 base, float3 blend, float opacity)
{
    return (BlendAdd(base, blend) * opacity + base * (1.0 - opacity));
}
#endif

#if defined(AE_BLENDMODE_MULTIPLAY) || defined(AE_BASE_BLENDMODE_MULTIPLAY) || defined(AE_ENV_BLENDMODE_MULTIPLAY)
float3 BlendMultiply(float3 base, float3 blend)
{
    return base * blend;
}

float3 BlendMultiply(float3 base, float3 blend, float opacity)
{
    return (BlendMultiply(base, blend) * opacity + base * (1.0 - opacity));
}
#endif

#if defined(AE_BLENDMODE_OVERLAY) || defined(AE_BASE_BLENDMODE_OVERLAY) || defined(AE_ENV_BLENDMODE_OVERLAY)
float BlendOverlay(float base, float blend)
{
    return base < 0.5 ? (2.0 * base * blend) : (1.0 - 2.0 * (1.0 - base) * (1.0 - blend));
}

float3 BlendOverlay(float3 base, float3 blend)
{
    return float3(BlendOverlay(base.r, blend.r), BlendOverlay(base.g, blend.g), BlendOverlay(base.b, blend.b));
}

float3 BlendOverlay(float3 base, float3 blend, float opacity)
{
    return (BlendOverlay(base, blend) * opacity + base * (1.0 - opacity));
}
#endif

#if defined(AE_BLENDMODE_SOFTLIGHT) || defined(AE_BASE_BLENDMODE_SOFTLIGHT) || defined(AE_ENV_BLENDMODE_SOFTLIGHT)
float BlendSoftLight(float base, float blend)
{
    return (blend < 0.5) ? (2.0 * base * blend + base * base * (1.0 - 2.0 * blend)):(sqrt(base) * (2.0 * blend - 1.0) + 2.0 * base * (1.0 - blend));
}

float3 BlendSoftLight(float3 base, float3 blend)
{
    return float3(BlendSoftLight(base.r, blend.r), BlendSoftLight(base.g, blend.g), BlendSoftLight(base.b, blend.b));
}

float3 BlendSoftLight(float3 base, float3 blend, float opacity)
{
    return (BlendSoftLight(base, blend) * opacity + base * (1.0 - opacity));
}
#endif

#if defined(AE_BLENDMODE_AVERAGE) || defined(AE_BASE_BLENDMODE_AVERAGE) || defined(AE_ENV_BLENDMODE_AVERAGE)
float3 BlendAverage(float3 base, float3 blend)
{
    return (base + blend) / 2.0;
}

float3 BlendAverage(float3 base, float3 blend, float opacity)
{
    return (BlendAverage(base, blend) * opacity + base * (1.0 - opacity));
}
#endif

#if defined(AE_BLENDMODE_COLORBURN) || defined(AE_BASE_BLENDMODE_COLORBURN) || defined(AE_ENV_BLENDMODE_COLORBURN)
float BlendColorBurn(float base, float blend)
{
    return (blend == 0.0) ? blend : max((1.0 - ((1.0 - base) / blend)),0.0);
}

float3 BlendColorBurn(float3 base, float3 blend)
{
    return float3(BlendColorBurn(base.r, blend.r), BlendColorBurn(base.g, blend.g), BlendColorBurn(base.b, blend.b));
}

float3 BlendColorBurn(float3 base, float3 blend, float opacity)
{
    return (BlendColorBurn(base, blend) * opacity + base * (1.0 - opacity));
}
#endif

#if defined(AE_BLENDMODE_COLORDODGE) || defined(AE_BASE_BLENDMODE_COLORDODGE) || defined(AE_ENV_BLENDMODE_COLORDODGE)
float BlendColorDodge(float base, float blend)
{
    return (blend == 1.0) ? blend : min(base / (1.0 - blend), 1.0);
}

float3 BlendColorDodge(float3 base, float3 blend)
{
    return float3(BlendColorDodge(base.r, blend.r), BlendColorDodge(base.g, blend.g), BlendColorDodge(base.b, blend.b));
}

float3 BlendColorDodge(float3 base, float3 blend, float opacity)
{
    return (BlendColorDodge(base, blend) * opacity + base * (1.0 - opacity));
}
#endif

#if defined(AE_BLENDMODE_DARKEN) || defined(AE_BASE_BLENDMODE_DARKEN) || defined(AE_ENV_BLENDMODE_DARKEN)
float BlendDarken(float base, float blend)
{
    return min(blend,base);
}

float3 BlendDarken(float3 base, float3 blend)
{
    return float3(BlendDarken(base.r,blend.r), BlendDarken(base.g,blend.g), BlendDarken(base.b,blend.b));
}

float3 BlendDarken(float3 base, float3 blend, float opacity)
{
    return (BlendDarken(base, blend) * opacity + base * (1.0 - opacity));
}
#endif

#if defined(AE_BLENDMODE_DIFFERENCE) || defined(AE_BASE_BLENDMODE_DIFFERENCE) || defined(AE_ENV_BLENDMODE_DIFFERENCE)
float3 BlendDifference(float3 base, float3 blend)
{
    return abs(base - blend);
}

float3 BlendDifference(float3 base, float3 blend, float opacity)
{
    return (BlendDifference(base, blend) * opacity + base * (1.0 - opacity));
}
#endif

#if defined(AE_BLENDMODE_EXCLUSION) || defined(AE_BASE_BLENDMODE_EXCLUSION) || defined(AE_ENV_BLENDMODE_EXCLUSION)
float3 BlendExclusion(float3 base, float3 blend)
{
    return base + blend - 2.0 * base * blend;
}

float3 BlendExclusion(float3 base, float3 blend, float opacity)
{
	return (BlendExclusion(base, blend) * opacity + base * (1.0 - opacity));
}
#endif

#if defined(AE_BLENDMODE_LIGHTEN) || defined(AE_BASE_BLENDMODE_LIGHTEN) || defined(AE_ENV_BLENDMODE_LIGHTEN)
float BlendLighten(float base, float blend)
{
    return max(blend,base);
}

float3 BlendLighten(float3 base, float3 blend)
{
    return float3(BlendLighten(base.r,blend.r), BlendLighten(base.g,blend.g), BlendLighten(base.b,blend.b));
}

float3 BlendLighten(float3 base, float3 blend, float opacity)
{
    return (BlendLighten(base, blend) * opacity + base * (1.0 - opacity));
}
#endif

#if defined(AE_BLENDMODE_LINEARDODGE) || defined(AE_BASE_BLENDMODE_LINEARDODGE) || defined(AE_ENV_BLENDMODE_LINEARDODGE)
float BlendLinearDodge(float base, float blend)
{
    return min(base + blend, 1.0);
}

float3 BlendLinearDodge(float3 base, float3 blend)
{
    return min(base + blend, float3(1.0));
}

float3 BlendLinearDodge(float3 base, float3 blend, float opacity)
{
    return (BlendLinearDodge(base, blend) * opacity + base * (1.0 - opacity));
}
#endif

// blend mode of light color
float3 Blend(float3 base, float3 blend, float alpha)
{
    blend = clamp(blend, 0.0, 1.0);
    float3 color = base * (1.0 - alpha) + blend * alpha;
#ifdef AE_BLENDMODE_SCREEN
    color = BlendScreen(base, blend, alpha);
#endif
#ifdef AE_BLENDMODE_ADD
    color = BlendAdd(base, blend, alpha);
#endif
#ifdef AE_BLENDMODE_MULTIPLAY
    color = BlendMultiply(base, blend, alpha);
#endif
#ifdef AE_BLENDMODE_OVERLAY
    color = BlendOverlay(base, blend, alpha);
#endif
#ifdef AE_BLENDMODE_SOFTLIGHT
    color = BlendSoftLight(base, blend, alpha);
#endif
#ifdef AE_BLENDMODE_AVERAGE
    color = BlendAverage(base, blend, alpha);
#endif
#ifdef AE_BLENDMODE_COLORBURN
    color = BlendColorBurn(base, blend, alpha);
#endif
#ifdef AE_BLENDMODE_COLORDODGE
    color = BlendColorDodge(base, blend, alpha);
#endif
#ifdef AE_BLENDMODE_DARKEN
    color = BlendDarken(base, blend, alpha);
#endif
#ifdef AE_BLENDMODE_DIFFERENCE
    color = BlendDifference(base, blend, alpha);
#endif
#ifdef AE_BLENDMODE_EXCLUSION
    color = BlendExclusion(base, blend, alpha);
#endif
#ifdef AE_BLENDMODE_LIGHTEN
    color = BlendLighten(base, blend, alpha);
#endif
#ifdef AE_BLENDMODE_LINEARDODGE
    color = BlendLinearDodge(base, blend, alpha);
#endif
    return color;
}

// blend mode of base color --------------------------------------------------------------
#ifdef AE_BASECOLOR_ENABLE
float3 BaseBlend(float3 base, float3 blend, float alpha)
{
    float nonZeroAlpha = step(0.0, -alpha) * 0.000001 + alpha;
    blend = clamp(blend / nonZeroAlpha, 0.0, 1.0);
    float3 color = base * (1.0 - alpha) + blend * alpha;
#ifdef AE_BASE_BLENDMODE_SCREEN
    color = BlendScreen(base, blend, alpha);
#endif
#ifdef AE_BASE_BLENDMODE_ADD
    color = BlendAdd(base, blend, alpha);
#endif
#ifdef AE_BASE_BLENDMODE_MULTIPLAY
    color = BlendMultiply(base, blend, alpha);
#endif
#ifdef AE_BASE_BLENDMODE_OVERLAY
    color = BlendOverlay(base, blend, alpha);
#endif
#ifdef AE_BASE_BLENDMODE_SOFTLIGHT
    color = BlendSoftLight(base, blend, alpha);
#endif
#ifdef AE_BASE_BLENDMODE_AVERAGE
    color = BlendAverage(base, blend, alpha);
#endif
#ifdef AE_BASE_BLENDMODE_COLORBURN
    color = BlendColorBurn(base, blend, alpha);
#endif
#ifdef AE_BASE_BLENDMODE_COLORDODGE
    color = BlendColorDodge(base, blend, alpha);
#endif
#ifdef AE_BASE_BLENDMODE_DARKEN
    color = BlendDarken(base, blend, alpha);
#endif
#ifdef AE_BASE_BLENDMODE_DIFFERENCE
    color = BlendDifference(base, blend, alpha);
#endif
#ifdef AE_BASE_BLENDMODE_EXCLUSION
    color = BlendExclusion(base, blend, alpha);
#endif
#ifdef AE_BASE_BLENDMODE_LIGHTEN
    color = BlendLighten(base, blend, alpha);
#endif
#ifdef AE_BASE_BLENDMODE_LINEARDODGE
    color = BlendLinearDodge(base, blend, alpha);
#endif
    return color;
}
#endif

#ifdef AE_ENVIROMENT_ENABLE
// blend mode of enviroment
float3 EnviromentBlend(float3 base, float3 blend, float alpha)
{
    blend = clamp(blend, 0.0, 1.0);
    float3 color = base * (1.0 - alpha) + blend * alpha;
#ifdef AE_ENV_BLENDMODE_SCREEN
    color = BlendScreen(base, blend, alpha);
#endif
#ifdef AE_ENV_BLENDMODE_ADD
    color = BlendAdd(base, blend, alpha);
#endif
#ifdef AE_ENV_BLENDMODE_MULTIPLAY
    color = BlendMultiply(base, blend, alpha);
#endif
#ifdef AE_ENV_BLENDMODE_OVERLAY
    color = BlendOverlay(base, blend, alpha);
#endif
#ifdef AE_ENV_BLENDMODE_SOFTLIGHT
    color = BlendSoftLight(base, blend, alpha);
#endif
#ifdef AE_ENV_BLENDMODE_AVERAGE
    color = BlendAverage(base, blend, alpha);
#endif
#ifdef AE_ENV_BLENDMODE_COLORBURN
    color = BlendColorBurn(base, blend, alpha);
#endif
#ifdef AE_ENV_BLENDMODE_COLORDODGE
    color = BlendColorDodge(base, blend, alpha);
#endif
#ifdef AE_ENV_BLENDMODE_DARKEN
    color = BlendDarken(base, blend, alpha);
#endif
#ifdef AE_ENV_BLENDMODE_DIFFERENCE
    color = BlendDifference(base, blend, alpha);
#endif
#ifdef AE_ENV_BLENDMODE_EXCLUSION
    color = BlendExclusion(base, blend, alpha);
#endif
#ifdef AE_ENV_BLENDMODE_LIGHTEN
    color = BlendLighten(base, blend, alpha);
#endif
#ifdef AE_ENV_BLENDMODE_LINEARDODGE
    color = BlendLinearDodge(base, blend, alpha);
#endif
    return color;
}
#endif

#ifdef AE_NORMALTEX_ENABLE
float3x3 GetRotation(float3 vecAft)
{
    // vecBef = float3(0.0, 0.0, 1.0)
    float3 rotateAxis = normalize(float3(-vecAft.y, vecAft.x, 0.0));
    float cosAngle = vecAft.z;
    float sinAngle = sin(acos(cosAngle));
    float3x3 rotate;
    // Rodrigues' rotation formula
    rotate[0][0] = cosAngle + (1.0 - cosAngle) * rotateAxis.x * rotateAxis.x;
    rotate[0][1] = (1.0 - cosAngle) * rotateAxis.x * rotateAxis.y - sinAngle * rotateAxis.z;
    rotate[0][2] = (1.0 - cosAngle) * rotateAxis.x * rotateAxis.z + sinAngle * rotateAxis.y;
    rotate[1][0] = (1.0 - cosAngle) * rotateAxis.x * rotateAxis.y + sinAngle * rotateAxis.z;
    rotate[1][1] = cosAngle + (1.0 - cosAngle) * rotateAxis.y * rotateAxis.y;
    rotate[1][2] = (1.0 - cosAngle) * rotateAxis.y * rotateAxis.z - sinAngle * rotateAxis.x;
    rotate[2][0] = (1.0 - cosAngle) * rotateAxis.z * rotateAxis.x - sinAngle * rotateAxis.y;
    rotate[2][1] = (1.0 - cosAngle) * rotateAxis.y * rotateAxis.z + sinAngle * rotateAxis.x;
    rotate[2][2] = cosAngle + (1.0 - cosAngle) * rotateAxis.z * rotateAxis.z;
    return rotate;
}

float3 GetNormal(float3 normalBase, float3 normalTex, constant buffer_t& uniforms)
{
    float3x3 rotate = GetRotation(normalBase);
    return normalize(mix(float3(0.0, 0.0, 1.0), normalTex, uniforms.uNormalIntensity) * rotate);
}
#endif

float3 GetFresnel(float hov, float3 F0)
{
    float3 fresnel = F0 + (float3(1.0) - F0) * pow((1.0 - hov), fresnelPow);
    return fresnel;
}

float GetDGGX(float noh, float roughness)
{
    float r2 = roughness * roughness;
    float r4 = r2 * r2;
    float nhGGX = noh * noh * (r4 - 1.0) + 1.0;
    nhGGX = max(nhGGX, 0.001);
    float D = r4 / (PI * nhGGX * nhGGX);
    return D;
}

float GetGSmith(float nov, float nol, float roughness)
{
    float r2 = roughness + 1.0;
    float r4 = r2 * r2 / 8.0;
    float nvSmith = nov / (nov * (1.0 - r4) + r4 + 0.001);
    float nlSmith = nol / (nol * (1.0 - r4) + r4 + 0.001);
    float G = nvSmith * nlSmith;
    return G;
}

float3 GetDiffuse(float3 diffuseColor)
{
    diffuseColor = diffuseColor / PI; 
    return diffuseColor;
}

float3 GetBRDF(float3 normal, float3 viewDir, float3 albedo, constant buffer_t& uniforms)
{
    float3 colorRes = float3(0.0);
#ifdef AE_LIGHT_ENABLE
    float nov = max(0.0, dot(normal, viewDir));
    int lightNum = 0;
    float4x4 lightColor;
    float4x4 lightDir;
#ifdef AE_LIGHT_1_ENABLE
    lightColor[lightNum] = uniforms.uLight1Color;
    lightDir[lightNum] = float4(uniforms.uLight1Dir, 0.0) * uniforms.uLight1Rotate;
    lightNum++;
#endif
#ifdef AE_LIGHT_2_ENABLE
    lightColor[lightNum] = uniforms.uLight2Color;
    lightDir[lightNum] = float4(uniforms.uLight2Dir, 0.0) * uniforms.uLight2Rotate;
    lightNum++;
#endif
#ifdef AE_LIGHT_3_ENABLE
    lightColor[lightNum] = uniforms.uLight3Color;
    lightDir[lightNum] = float4(uniforms.uLight3Dir, 0.0) * uniforms.uLight3Rotate;
    lightNum++;
#endif
#ifdef AE_LIGHT_4_ENABLE
    lightColor[lightNum] = uniforms.uLight4Color;
    lightDir[lightNum] = float4(uniforms.uLight4Dir, 0.0) * uniforms.uLight4Rotate;
    lightNum++;
#endif
    float3 F0 = mix(float3(F0Base), albedo, uniforms.uMetallic);
    for (int i = 0; i < lightNum; i++)
    {
        float3 lightDir_i = normalize(-lightDir[i].xyz); // Renamed from 'lightDir'
        float3 h = normalize(lightDir_i + viewDir);
        float nol = max(0.0, dot(normal, lightDir_i));
        float noh = max(0.0, dot(normal, h));
        float hov = max(0.0, dot(h, viewDir));
        float D = GetDGGX(noh, uniforms.uRoughness);
        float G = GetGSmith(nov, nol, uniforms.uRoughness);
        float3 fresnel = GetFresnel(hov, F0);
        // float3 ks = fresnel;
        float3 kd = (float3(1.0) - uniforms.uMetallic) * (1.0 - uniforms.uMetallic);
        float3 diffuse = GetDiffuse(albedo) * nol * kd;
        float3 specular = D * G * fresnel;
        float3 color = (specular + diffuse) * lightColor[i].rgb * lightColor[i].a;
        colorRes += color;
    }
#endif
    return colorRes;
}

// Enviroment-------------------------------------------------------------------
#ifdef AE_ENVIROMENT_ENABLE
float Atan2(float x, float y)
{
    float signx = x < 0.0 ? -1.0 : 1.0;
    return signx * acos(clamp(y / length(float2(x, y)), -1.0, 1.0));
}

float2 DirToPanoramicTexCoords(float3 reflDir, float rotation)
{
    float2 uv;
    uv.x = Atan2(reflDir.x, -reflDir.z) - PI / 2.0;
    uv.y = acos(reflDir.y);
    uv = uv / float2(2.0 * PI, PI);
    uv.x += rotation;
    uv.x = fract(uv.x + floor(uv.x) + 1.0);
    return uv;
}

float3 IBLShading(float3 normalBase, float3 normal, float enviromentNormalInt, 
                  texture2d<float> envTexture, sampler envTextureSmplr, 
                  float rotation, main0_in& in, constant buffer_t& uniforms)
{
    float3 viewDir = normalize(uniforms.u_WorldSpaceCameraPos - in.pos0);
    float3 normalEnv = normalBase;
#ifdef AE_NORMALTEX_ENABLE
    normalEnv = mix(float3(0.0, 0.0, 1.0), normal, enviromentNormalInt);
    normalEnv = GetNormal(normalBase, normalEnv, uniforms);
#endif
    float3 reflectDir = normalize(reflect(in.pos0 - uniforms.u_WorldSpaceCameraPos, normalEnv));
    float2 uv = DirToPanoramicTexCoords(reflectDir, rotation);
    float3 radiance = envTexture.sample(envTextureSmplr, uv).rgb;
    return radiance;
}

float3 EnviromentColor(float3 normalBase, float3 normal, main0_in in, constant buffer_t& uniforms
#ifdef AE_ENVIROMENT_ENABLE
    , texture2d<float> uEnviroment, sampler uEnviromentSmplr
    , texture2d<float> uEnviromentMask, sampler uEnviromentMaskSmplr
#ifdef AE_ENVIROMENT_EXTRA
    , texture2d<float> uEnviroment2, sampler uEnviroment2Smplr
    , texture2d<float> uEnviromentMask2, sampler uEnviromentMask2Smplr
#endif
#endif
)
{
    float3 color = float3(0.0);
    float alpha = uEnviromentMask.sample(uEnviromentMaskSmplr, in.uv0).r;
    float3 enviromentColor = IBLShading(normalBase, normal, uniforms.uEnviromentNormalInt, uEnviroment, uEnviromentSmplr, uniforms.uRotation + uniforms.uEnvRotate, in, uniforms);
    enviromentColor *= alpha * uniforms.uEnvExposure;
    color += enviromentColor.rgb;
#ifdef AE_ENVIROMENT_EXTRA
    alpha = uEnviromentMask2.sample(uEnviromentMask2Smplr, in.uv0).r;
    enviromentColor = IBLShading(normalBase, normal, uniforms.uEnviromentNormalInt2, uEnviroment2, uEnviroment2Smplr, uniforms.uRotation2 + uniforms.uEnvRotate2, in, uniforms);
    enviromentColor *= alpha * uniforms.uEnvExposure2;
    color += enviromentColor.rgb;
#endif
    return color;
}
#endif    // Enviroment----------------------------------------------------------------

float GetFaceSeg(main0_in in, constant buffer_t& uniforms
#ifdef AE_FACESEG_ENABLE
    , texture2d<float> uFaceSeg, sampler uFaceSegSmplr
#endif
#ifdef AE_TEETHSEG_ENABLE
    , texture2d<float> uTeethSeg, sampler uTeethSegSmplr
#endif
)
{
    float weight = 1.0;
#ifdef AE_FACESEG_ENABLE
    float4 maskFace = uFaceSeg.sample(uFaceSegSmplr, in.faceUV);
    float weightFace = maskFace.r;
    // 0.1, to avoid some basecase at the edge
    float uvFlagFace = 1.0 - step(0.1, in.faceUV.y);
    weightFace = max(uvFlagFace, weightFace);
    uvFlagFace = step(0.0, in.faceUV.x);
    float uvFlagFace2 = 1.0 - step(1.0, in.faceUV.x);
    weightFace = weightFace * uvFlagFace * uvFlagFace2;
    weightFace = max(weightFace, 1.0 - uniforms.uFaceSegDetected);
    weight = min(weight, weightFace);
#endif
#ifdef AE_TEETHSEG_ENABLE
    float4 maskTeeth = uTeethSeg.sample(uTeethSegSmplr, in.teethUV);
    float weightTeeth = maskTeeth.r;
    float uvFlagTeeth = step(0.0, in.teethUV.x);
    float uvFlagTeeth2 = 1.0 - step(1.0, in.teethUV.x);
    weightTeeth = 1.0 - weightTeeth * uvFlagTeeth * uvFlagTeeth2;
    weightTeeth = max(weightTeeth, 1.0 - uniforms.uTeethSegDetected);
    weight = min(weight, weightTeeth);
#endif
    return weight;
}

fragment main0_out main0(
    main0_in in [[stage_in]], 
    constant buffer_t& buffer,
#ifdef AE_ALBEDOTEX_ENABLE
    texture2d<float> uAlbedoTexture [[texture(0)]],
    sampler uAlbedoTextureSmplr [[sampler(0)]],
#endif
#ifdef AE_NORMALTEX_ENABLE
    texture2d<float> uNormalTexture [[texture(1)]],
    sampler uNormalTextureSmplr [[sampler(1)]],
#endif
#ifdef AE_EMISSIVE
    texture2d<float> uEmissiveTexture [[texture(2)]],
    sampler uEmissiveTextureSmplr [[sampler(2)]],
    #endif
#ifdef AE_ENVIROMENT_ENABLE
    texture2d<float> uEnviroment [[texture(3)]],
    sampler uEnviromentSmplr [[sampler(3)]],
    texture2d<float> uEnviromentMask [[texture(4)]],
    sampler uEnviromentMaskSmplr [[sampler(4)]],
#ifdef AE_ENVIROMENT_EXTRA
    texture2d<float> uEnviroment2 [[texture(5)]],
    sampler uEnviroment2Smplr [[sampler(5)]],
    texture2d<float> uEnviromentMask2 [[texture(6)]],
    sampler uEnviromentMask2Smplr [[sampler(6)]],
#endif
#endif
#ifdef AE_BASECOLOR_ENABLE
    texture2d<float> uBaseTexture [[texture(7)]],
    sampler uBaseTextureSmplr [[sampler(7)]],
#endif
#ifdef AE_FACESEG_ENABLE
    texture2d<float> uFaceSeg [[texture(8)]],
    sampler uFaceSegSmplr [[sampler(8)]],
#endif
#ifdef AE_TEETHSEG_ENABLE
    texture2d<float> uTeethSeg [[texture(9)]],
    sampler uTeethSegSmplr [[sampler(9)]],
#endif
    texture2d<float> u_FBOTexture [[texture(10)]],
    sampler u_FBOTextureSmplr [[sampler(10)]]
)
{
    main0_out out = {};
    float4 srcColor = u_FBOTexture.sample(u_FBOTextureSmplr, in.uv1); // Sample from texture

    if (in.normal0.x == 0.0 && in.normal0.y == 0.0 && in.normal0.z == 0.0) {
        out.gl_FragColor = srcColor;
        return out;
    } else {
        float4 baseColor = srcColor;
#ifdef AE_BASECOLOR_ENABLE
        float4 colorTex = uBaseTexture.sample(uBaseTextureSmplr, in.uv0);
#ifdef AE_BASETEX_COLORMODE
        colorTex.rgb = colorTex.rgb * buffer.uBaseColor.rgb * buffer.uBaseColor.a;
#else
        colorTex.a = colorTex.r;
        colorTex.rgb = buffer.uBaseColor.rgb * buffer.uBaseColor.a;
#endif
        baseColor.rgb = BaseBlend(srcColor.rgb, colorTex.rgb, colorTex.a);
#endif
        float3x3 normalMatrix = float3x3(buffer.uModel[0].xyz, 
                                         buffer.uModel[1].xyz, 
                                         buffer.uModel[2].xyz);
        float3 normalBase = normalize(normalMatrix * in.normal0);
        float3 normal = normalBase;
        float3 normalTex = float3(0.0, 0.0, 1.0);
#ifdef AE_NORMALTEX_ENABLE
        normalTex = normalize((uNormalTexture.sample(uNormalTextureSmplr, in.uv0) * 2.0 - 1.0).rgb);
        normal = GetNormal(normalBase, normalTex, buffer);
#endif
        float3 viewDir = normalize(buffer.u_WorldSpaceCameraPos - in.pos0);
        float3 albedo = baseColor.rgb * buffer.uAlbedoColor.rgb * buffer.uAlbedoColor.a;
        float4 alphaAlbedo = float4(0.0, 0.0, 0.0, 1.0);
#ifdef AE_ALBEDOTEX_ENABLE
        alphaAlbedo = uAlbedoTexture.sample(uAlbedoTextureSmplr, in.uv0);
#ifdef AE_ALBEDO_COLORMODE
        albedo = albedo * alphaAlbedo.rgb;
#else
        alphaAlbedo.a = alphaAlbedo.r;
#endif
#endif
        float3 lightColor = GetBRDF(normal, viewDir, albedo, buffer);
        float3 color = lightColor;
#ifdef AE_EMISSIVE
        float4 alphaEmission = uEmissiveTexture.sample(uEmissiveTextureSmplr, in.uv0);
#ifdef AE_EMISSIVE_COLORMODE
        color += buffer.uEmissiveColor.rgb * buffer.uEmissiveColor.a * alphaEmission.rgb * alphaEmission.a;
#else
        color += buffer.uEmissiveColor.rgb * buffer.uEmissiveColor.a * alphaEmission.r;
#endif
#endif
        color = Blend(baseColor.rgb, color.rgb, alphaAlbedo.r);
#ifdef AE_ENVIROMENT_ENABLE
        float3 envColor = EnviromentColor(normalBase, normalTex, in, buffer
            , uEnviroment, uEnviromentSmplr
            , uEnviromentMask, uEnviromentMaskSmplr
#ifdef AE_ENVIROMENT_EXTRA
            , uEnviroment2, uEnviroment2Smplr
            , uEnviromentMask2, uEnviromentMask2Smplr
#endif
        );
        color = EnviromentBlend(color, envColor, 1.0);
#endif
        float segWeight = GetFaceSeg(in, buffer
#ifdef AE_FACESEG_ENABLE
            , uFaceSeg, uFaceSegSmplr
#endif
#ifdef AE_TEETHSEG_ENABLE
            , uTeethSeg, uTeethSegSmplr
#endif
        );
        color = mix(srcColor.rgb, color, buffer.uOpacity * segWeight);
        color = clamp(color, 0.0, 1.0);
        out.gl_FragColor = float4(color, 1.0);
        return out;
    }
}
