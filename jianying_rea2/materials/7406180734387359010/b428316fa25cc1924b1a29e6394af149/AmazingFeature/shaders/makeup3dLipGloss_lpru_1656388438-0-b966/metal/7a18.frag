#pragma clang diagnostic ignored "-Wmissing-prototypes"

#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

#ifdef AE_BASECOLOR_ENABLE
#undef AE_EMISSIVE     // sampler2D limit
#endif

struct buffer_t
{
    float uMetallic;
    float uRoughness;
    float4x4 uModel;
    float3 u_WorldSpaceCameraPos;
    float4 uAlbedoColor;
    float uOpacity;

#ifdef AE_NORMALTEX_ENABLE
    float uNormalIntensity;
#endif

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

struct main0_out
{
    float4 gl_FragColor [[color(0)]];
};

struct main0_in
{
    float3 pos0 [[user(pos0)]];
    float2 uv0 [[user(uv0)]];
    float2 uv1 [[user(uv1)]];
    float3 normal0 [[user(normal0)]];
#ifdef AE_FACESEG_ENABLE
    float2 faceUV [[user(faceUV)]];
#endif
#ifdef AE_TEETHSEG_ENABLE
    float2 teethUV [[user(teethUV)]];
#endif
};

#define fresnelPow (5.0)
#define PI (3.141592653)
#define F0Base (0.04)

// blend----------------------------------------------------------------------------------------------
#if defined(AE_BLENDMODE_SCREEN) || defined(AE_BASE_BLENDMODE_SCREEN) || defined(AE_ENV_BLENDMODE_SCREEN)
static inline __attribute__((always_inline))
float3 BlendScreen(thread const float3& base, thread const float3& blend)
{
    return float3(1.0) - ((float3(1.0) - base) * (float3(1.0) - blend));
}

static inline __attribute__((always_inline))
float3 BlendScreen(thread const float3& base, thread const float3& blend, thread const float& opacity)
{
    float3 param = base;
    float3 param_1 = blend;
    return (BlendScreen(param, param_1) * opacity) + (base * (1.0 - opacity));
}
#endif

#if defined(AE_BLENDMODE_ADD) || defined(AE_BASE_BLENDMODE_ADD) || defined(AE_ENV_BLENDMODE_ADD)
static inline __attribute__((always_inline))
float3 BlendAdd(thread const float3& base, thread const float3& blend)
{
    return fast::min(base + blend, float3(1.0));
}

static inline __attribute__((always_inline))
float3 BlendAdd(thread const float3& base, thread const float3& blend, thread const float& opacity)
{
    float3 param = base;
    float3 param_1 = blend;
    return (BlendAdd(param, param_1) * opacity) + (base * (1.0 - opacity));
}
#endif

#if defined(AE_BLENDMODE_MULTIPLAY) || defined(AE_BASE_BLENDMODE_MULTIPLAY) || defined(AE_ENV_BLENDMODE_MULTIPLAY)
static inline __attribute__((always_inline))
float3 BlendMultiply(thread const float3& base, thread const float3& blend)
{
    return base * blend;
}

static inline __attribute__((always_inline))
float3 BlendMultiply(thread const float3& base, thread const float3& blend, thread const float& opacity)
{
    float3 param = base;
    float3 param_1 = blend;
    return (BlendMultiply(param, param_1) * opacity) + (base * (1.0 - opacity));
}
#endif

#if defined(AE_BLENDMODE_OVERLAY) || defined(AE_BASE_BLENDMODE_OVERLAY) || defined(AE_ENV_BLENDMODE_OVERLAY)
static inline __attribute__((always_inline))
float BlendOverlay(thread const float& base, thread const float& blend)
{
    return base < 0.5 ? (2.0 * base * blend) : (1.0 - 2.0 * (1.0 - base) * (1.0 - blend));
}

static inline __attribute__((always_inline))
float3 BlendOverlay(thread const float3& base, thread const float3& blend)
{
    float param = base.r;
    float param_1 = blend.r;
    float param_2 = base.g;
    float param_3 = blend.g;
    float param_4 = base.b;
    float param_5 = blend.b;
    return float3(BlendOverlay(param, param_1), BlendOverlay(param_2, param_3), BlendOverlay(param_4, param_5));
}

static inline __attribute__((always_inline))
float3 BlendOverlay(thread const float3& base, thread const float3& blend, thread const float& opacity)
{
    float3 param = base;
    float3 param_1 = blend;
    return (BlendOverlay(param, param_1) * opacity) + (base * (1.0 - opacity));
}
#endif

#if defined(AE_BLENDMODE_SOFTLIGHT) || defined(AE_BASE_BLENDMODE_SOFTLIGHT) || defined(AE_ENV_BLENDMODE_SOFTLIGHT)
static inline __attribute__((always_inline))
float BlendSoftLight(thread const float& base, thread const float& blend)
{
    return (blend < 0.5) ? (2.0 * base * blend + base * base * (1.0 - 2.0 * blend)):(sqrt(base) * (2.0 * blend - 1.0) + 2.0 * base * (1.0 - blend));
}

static inline __attribute__((always_inline))
float3 BlendSoftLight(thread const float3& base, thread const float3& blend)
{
    float param = base.r;
    float param_1 = blend.r;
    float param_2 = base.g;
    float param_3 = blend.g;
    float param_4 = base.b;
    float param_5 = blend.b;
    return float3(BlendSoftLight(param, param_1), BlendSoftLight(param_2, param_3), BlendSoftLight(param_4, param_5));
}

static inline __attribute__((always_inline))
float3 BlendSoftLight(thread const float3& base, thread const float3& blend, thread const float& opacity)
{
    float3 param = base;
    float3 param_1 = blend;
    return (BlendSoftLight(param, param_1) * opacity) + (base * (1.0 - opacity));
}
#endif

#if defined(AE_BLENDMODE_AVERAGE) || defined(AE_BASE_BLENDMODE_AVERAGE) || defined(AE_ENV_BLENDMODE_AVERAGE)
static inline __attribute__((always_inline))
float3 BlendAverage(thread const float3& base, thread const float3& blend)
{
    return (base + blend) / float3(2.0);
}

static inline __attribute__((always_inline))
float3 BlendAverage(thread const float3& base, thread const float3& blend, thread const float& opacity)
{
    float3 param = base;
    float3 param_1 = blend;
    return (BlendAverage(param, param_1) * opacity) + (base * (1.0 - opacity));
}
#endif

#if defined(AE_BLENDMODE_COLORBURN) || defined(AE_BASE_BLENDMODE_COLORBURN) || defined(AE_ENV_BLENDMODE_COLORBURN)
static inline __attribute__((always_inline))
float BlendColorBurn(thread const float& base, thread const float& blend)
{
    return (blend == 0.0) ? blend : fast::max((1.0 - ((1.0 - base) / blend)), 0.0);
}

static inline __attribute__((always_inline))
float3 BlendColorBurn(thread const float3& base, thread const float3& blend)
{
    float param = base.r;
    float param_1 = blend.r;
    float param_2 = base.g;
    float param_3 = blend.g;
    float param_4 = base.b;
    float param_5 = blend.b;
    return float3(BlendColorBurn(param, param_1), BlendColorBurn(param_2, param_3), BlendColorBurn(param_4, param_5));
}

static inline __attribute__((always_inline))
float3 BlendColorBurn(thread const float3& base, thread const float3& blend, thread const float& opacity)
{
    float3 param = base;
    float3 param_1 = blend;
    return (BlendColorBurn(param, param_1) * opacity) + (base * (1.0 - opacity));
}
#endif

#if defined(AE_BLENDMODE_COLORDODGE) || defined(AE_BASE_BLENDMODE_COLORDODGE) || defined(AE_ENV_BLENDMODE_COLORDODGE)
static inline __attribute__((always_inline))
float BlendColorDodge(thread const float& base, thread const float& blend)
{
    return (blend == 1.0) ? blend : fast::min(base / (1.0 - blend), 1.0);
}

static inline __attribute__((always_inline))
float3 BlendColorDodge(thread const float3& base, thread const float3& blend)
{
    float param = base.r;
    float param_1 = blend.r;
    float param_2 = base.g;
    float param_3 = blend.g;
    float param_4 = base.b;
    float param_5 = blend.b;
    return float3(BlendColorDodge(param, param_1), BlendColorDodge(param_2, param_3), BlendColorDodge(param_4, param_5));
}

static inline __attribute__((always_inline))
float3 BlendColorDodge(thread const float3& base, thread const float3& blend, thread const float& opacity)
{
    float3 param = base;
    float3 param_1 = blend;
    return (BlendColorDodge(param, param_1) * opacity) + (base * (1.0 - opacity));
}
#endif

#if defined(AE_BLENDMODE_DARKEN) || defined(AE_BASE_BLENDMODE_DARKEN) || defined(AE_ENV_BLENDMODE_DARKEN)
static inline __attribute__((always_inline))
float BlendDarken(thread const float& base, thread const float& blend)
{
    return fast::min(blend,base);
}

static inline __attribute__((always_inline))
float3 BlendDarken(thread const float3& base, thread const float3& blend)
{
    float param = base.r;
    float param_1 = blend.r;
    float param_2 = base.g;
    float param_3 = blend.g;
    float param_4 = base.b;
    float param_5 = blend.b;
    return float3(BlendDarken(param, param_1), BlendDarken(param_2, param_3), BlendDarken(param_4, param_5));
}

static inline __attribute__((always_inline))
float3 BlendDarken(thread const float3& base, thread const float3& blend, thread const float& opacity)
{
    float3 param = base;
    float3 param_1 = blend;
    return (BlendDarken(param, param_1) * opacity) + (base * (1.0 - opacity));
}
#endif

#if defined(AE_BLENDMODE_DIFFERENCE) || defined(AE_BASE_BLENDMODE_DIFFERENCE) || defined(AE_ENV_BLENDMODE_DIFFERENCE)
static inline __attribute__((always_inline))
float3 BlendDifference(thread const float3& base, thread const float3& blend)
{
    return abs(base - blend);
}

static inline __attribute__((always_inline))
float3 BlendDifference(thread const float3& base, thread const float3& blend, thread const float& opacity)
{
    float3 param = base;
    float3 param_1 = blend;
    return (BlendDifference(param, param_1) * opacity) + (base * (1.0 - opacity));
}
#endif

#if defined(AE_BLENDMODE_EXCLUSION) || defined(AE_BASE_BLENDMODE_EXCLUSION) || defined(AE_ENV_BLENDMODE_EXCLUSION)
static inline __attribute__((always_inline))
float3 BlendExclusion(thread const float3& base, thread const float3& blend)
{
    return (base + blend) - ((base * 2.0) * blend);
}

static inline __attribute__((always_inline))
float3 BlendExclusion(thread const float3& base, thread const float3& blend, thread const float& opacity)
{
    float3 param = base;
    float3 param_1 = blend;
    return (BlendExclusion(param, param_1) * opacity) + (base * (1.0 - opacity));
}
#endif

#if defined(AE_BLENDMODE_LIGHTEN) || defined(AE_BASE_BLENDMODE_LIGHTEN) || defined(AE_ENV_BLENDMODE_LIGHTEN)
static inline __attribute__((always_inline))
float BlendLighten(thread const float& base, thread const float& blend)
{
    return fast::max(blend, base);
}

static inline __attribute__((always_inline))
float3 BlendLighten(thread const float3& base, thread const float3& blend)
{
    float param = base.r;
    float param_1 = blend.r;
    float param_2 = base.g;
    float param_3 = blend.g;
    float param_4 = base.b;
    float param_5 = blend.b;
    return float3(BlendLighten(param, param_1), BlendLighten(param_2, param_3), BlendLighten(param_4, param_5));
}

static inline __attribute__((always_inline))
float3 BlendLighten(thread const float3& base, thread const float3& blend, thread const float& opacity)
{
    float3 param = base;
    float3 param_1 = blend;
    return (BlendLighten(param, param_1) * opacity) + (base * (1.0 - opacity));
}
#endif

#if defined(AE_BLENDMODE_LINEARDODGE) || defined(AE_BASE_BLENDMODE_LINEARDODGE) || defined(AE_ENV_BLENDMODE_LINEARDODGE)
static inline __attribute__((always_inline))
float BlendLinearDodge(thread const float& base, thread const float& blend)
{
    return fast::min(base + blend, 1.0);
}

static inline __attribute__((always_inline))
float3 BlendLinearDodge(thread const float3& base, thread const float3& blend)
{
    return fast::min(base + blend, float3(1.0));
}

static inline __attribute__((always_inline))
float3 BlendLinearDodge(thread const float3& base, thread const float3& blend, thread const float& opacity)
{
    float3 param = base;
    float3 param_1 = blend;
    return (BlendLinearDodge(param, param_1) * opacity) + (base * (1.0 - opacity));
}
#endif

// blend mode of light color
static inline __attribute__((always_inline))
float3 Blend(thread const float3& base, thread float3& blend, thread const float& alpha)
{
    blend = fast::clamp(blend, float3(0.0), float3(1.0));
    float3 color = (base * (1.0 - alpha)) + (blend * alpha);
    float3 param = base;
    float3 param_1 = blend;
    float param_2 = alpha;
#ifdef AE_BLENDMODE_SCREEN
    color = BlendScreen(param, param_1, param_2);
#endif
#ifdef AE_BLENDMODE_ADD
    color = BlendAdd(param, param_1, param_2);
#endif
#ifdef AE_BLENDMODE_MULTIPLAY
    color = BlendMultiply(param, param_1, param_2);
#endif
#ifdef AE_BLENDMODE_OVERLAY
    color = BlendOverlay(param, param_1, param_2);
#endif
#ifdef AE_BLENDMODE_SOFTLIGHT
    color = BlendSoftLight(param, param_1, param_2);
#endif
#ifdef AE_BLENDMODE_AVERAGE
    color = BlendAverage(param, param_1, param_2);
#endif
#ifdef AE_BLENDMODE_COLORBURN
    color = BlendColorBurn(param, param_1, param_2);
#endif
#ifdef AE_BLENDMODE_COLORDODGE
    color = BlendColorDodge(param, param_1, param_2);
#endif
#ifdef AE_BLENDMODE_DARKEN
    color = BlendDarken(param, param_1, param_2);
#endif
#ifdef AE_BLENDMODE_DIFFERENCE
    color = BlendDifference(param, param_1, param_2);
#endif
#ifdef AE_BLENDMODE_EXCLUSION
    color = BlendExclusion(param, param_1, param_2);
#endif
#ifdef AE_BLENDMODE_LIGHTEN
    color = BlendLighten(param, param_1, param_2);
#endif
#ifdef AE_BLENDMODE_LINEARDODGE
    color = BlendLinearDodge(param, param_1, param_2);
#endif
    return color;
}

// blend mode of base color --------------------------------------------------------------
#ifdef AE_BASECOLOR_ENABLE
static inline __attribute__((always_inline))
float3 BaseBlend(thread const float3& base, thread float3& blend, thread const float& alpha)
{
    float nonZeroAlpha = step(0.0, -alpha) * 0.000001 + alpha;
    blend = fast::clamp(blend / float3(nonZeroAlpha), float3(0.0), float3(1.0));
    float3 color = base * (1.0 - alpha) + blend * alpha;
    float3 param = base;
    float3 param_1 = blend;
    float param_2 = alpha;
#ifdef AE_BASE_BLENDMODE_SCREEN
    color = BlendScreen(param, param_1, param_2);
#endif
#ifdef AE_BASE_BLENDMODE_ADD
    color = BlendAdd(param, param_1, param_2);
#endif
#ifdef AE_BASE_BLENDMODE_MULTIPLAY
    color = BlendMultiply(param, param_1, param_2);
#endif
#ifdef AE_BASE_BLENDMODE_OVERLAY
    color = BlendOverlay(param, param_1, param_2);
#endif
#ifdef AE_BASE_BLENDMODE_SOFTLIGHT
    color = BlendSoftLight(param, param_1, param_2);
#endif
#ifdef AE_BASE_BLENDMODE_AVERAGE
    color = BlendAverage(param, param_1, param_2);
#endif
#ifdef AE_BASE_BLENDMODE_COLORBURN
    color = BlendColorBurn(param, param_1, param_2);
#endif
#ifdef AE_BASE_BLENDMODE_COLORDODGE
    color = BlendColorDodge(param, param_1, param_2);
#endif
#ifdef AE_BASE_BLENDMODE_DARKEN
    color = BlendDarken(param, param_1, param_2);
#endif
#ifdef AE_BASE_BLENDMODE_DIFFERENCE
    color = BlendDifference(param, param_1, param_2);
#endif
#ifdef AE_BASE_BLENDMODE_EXCLUSION
    color = BlendExclusion(param, param_1, param_2);
#endif
#ifdef AE_BASE_BLENDMODE_LIGHTEN
    color = BlendLighten(param, param_1, param_2);
#endif
#ifdef AE_BASE_BLENDMODE_LINEARDODGE
    color = BlendLinearDodge(param, param_1, param_2);
#endif
    return color;
}
#endif

#ifdef AE_ENVIROMENT_ENABLE
// blend mode of enviroment
static inline __attribute__((always_inline))
float3 EnviromentBlend(thread const float3& base, thread float3& blend, thread const float& alpha)
{
    blend = fast::clamp(blend, float3(0.0), float3(1.0));
    float3 color = base * (1.0 - alpha) + blend * alpha;
    float3 param = base;
    float3 param_1 = blend;
    float param_2 = alpha;
#ifdef AE_ENV_BLENDMODE_SCREEN
    color = BlendScreen(param, param_1, param_2);
#endif
#ifdef AE_ENV_BLENDMODE_ADD
    color = BlendAdd(param, param_1, param_2);
#endif
#ifdef AE_ENV_BLENDMODE_MULTIPLAY
    color = BlendMultiply(param, param_1, param_2);
#endif
#ifdef AE_ENV_BLENDMODE_OVERLAY
    color = BlendOverlay(param, param_1, param_2);
#endif
#ifdef AE_ENV_BLENDMODE_SOFTLIGHT
    color = BlendSoftLight(param, param_1, param_2);
#endif
#ifdef AE_ENV_BLENDMODE_AVERAGE
    color = BlendAverage(param, param_1, param_2);
#endif
#ifdef AE_ENV_BLENDMODE_COLORBURN
    color = BlendColorBurn(param, param_1, param_2);
#endif
#ifdef AE_ENV_BLENDMODE_COLORDODGE
    color = BlendColorDodge(param, param_1, param_2);
#endif
#ifdef AE_ENV_BLENDMODE_DARKEN
    color = BlendDarken(param, param_1, param_2);
#endif
#ifdef AE_ENV_BLENDMODE_DIFFERENCE
    color = BlendDifference(param, param_1, param_2);
#endif
#ifdef AE_ENV_BLENDMODE_EXCLUSION
    color = BlendExclusion(param, param_1, param_2);
#endif
#ifdef AE_ENV_BLENDMODE_LIGHTEN
    color = BlendLighten(param, param_1, param_2);
#endif
#ifdef AE_ENV_BLENDMODE_LINEARDODGE
    color = BlendLinearDodge(param, param_1, param_2);
#endif
    return color;
}
#endif

#ifdef AE_NORMALTEX_ENABLE
static inline __attribute__((always_inline))
float3x3 GetRotation(thread const float3& vecAft)
{
    // vecBef = vec3(0.0, 0.0, 1.0)
    float3 rotateAxis = fast::normalize(float3(-vecAft.y, vecAft.x, 0.0));
    float cosAngle = vecAft.z;
    float sinAngle = sin(acos(cosAngle));
    float3x3 rotate;
    // Rodrigues' rotation formula
    rotate[0].x = cosAngle + (((1.0 - cosAngle) * rotateAxis.x) * rotateAxis.x);
    rotate[0].y = (((1.0 - cosAngle) * rotateAxis.x) * rotateAxis.y) - (sinAngle * rotateAxis.z);
    rotate[0].z = (((1.0 - cosAngle) * rotateAxis.x) * rotateAxis.z) + (sinAngle * rotateAxis.y);
    rotate[1].x = (((1.0 - cosAngle) * rotateAxis.x) * rotateAxis.y) + (sinAngle * rotateAxis.z);
    rotate[1].y = cosAngle + (((1.0 - cosAngle) * rotateAxis.y) * rotateAxis.y);
    rotate[1].z = (((1.0 - cosAngle) * rotateAxis.y) * rotateAxis.z) - (sinAngle * rotateAxis.x);
    rotate[2].x = (((1.0 - cosAngle) * rotateAxis.z) * rotateAxis.x) - (sinAngle * rotateAxis.y);
    rotate[2].y = (((1.0 - cosAngle) * rotateAxis.y) * rotateAxis.z) + (sinAngle * rotateAxis.x);
    rotate[2].z = cosAngle + (((1.0 - cosAngle) * rotateAxis.z) * rotateAxis.z);
    return rotate;
}

static inline __attribute__((always_inline))
float3 GetNormal(thread const float3& normalBase, thread const float3& normalTex, constant float& uNormalIntensity)
{
    float3 param = normalBase;
    float3x3 rotate = GetRotation(param);
    return fast::normalize(mix(float3(0.0, 0.0, 1.0), normalTex, float3(uNormalIntensity)) * rotate);
}
#endif

static inline __attribute__((always_inline))
float3 GetFresnel(thread const float& hov, thread const float3& F0)
{
    float3 fresnel = F0 + ((float3(1.0) - F0) * pow(1.0 - hov, fresnelPow));
    return fresnel;
}

static inline __attribute__((always_inline))
float GetDGGX(thread const float& noh, thread const float& roughness)
{
    float r2 = roughness * roughness;
    float r4 = r2 * r2;
    float nhGGX = ((noh * noh) * (r4 - 1.0)) + 1.0;
    nhGGX = fast::max(nhGGX, 0.001);
    float D = r4 / ((PI * nhGGX) * nhGGX);
    return D;
}

static inline __attribute__((always_inline))
float GetGSmith(thread const float& nov, thread const float& nol, thread const float& roughness)
{
    float r2 = roughness + 1.0;
    float r4 = (r2 * r2) / 8.0;
    float nvSmith = nov / (((nov * (1.0 - r4)) + r4) + 0.001);
    float nlSmith = nol / (((nol * (1.0 - r4)) + r4) + 0.001);
    float G = nvSmith * nlSmith;
    return G;
}

static inline __attribute__((always_inline))
float3 GetDiffuse(thread float3& diffuseColor)
{
    diffuseColor /= float3(PI);
    return diffuseColor;
}

static inline __attribute__((always_inline))
float3 GetBRDF(thread const float3& normal, thread const float3& viewDir, thread const float3& albedo,
               thread const float4& uLight1Color, thread const float3& uLight1Dir, thread const float4x4& uLight1Rotate,
               thread const float4& uLight2Color, thread const float3& uLight2Dir, thread const float4x4& uLight2Rotate,
               thread const float4& uLight3Color, thread const float3& uLight3Dir, thread const float4x4& uLight3Rotate,
               thread const float4& uLight4Color, thread const float3& uLight4Dir, thread const float4x4& uLight4Rotate,
               constant float& uMetallic, constant float& uRoughness)
{
    float3 colorRes = float3(0.0);

#ifdef AE_LIGHT_ENABLE
    float nov = fast::max(0.0, dot(normal, viewDir));
    int lightNum = 0;
    float4x4 lightColor;
    float4x4 lightDir;
#ifdef AE_LIGHT_1_ENABLE
    lightColor[lightNum] = uLight1Color;
    lightDir[lightNum] = float4(uLight1Dir, 0.0) * uLight1Rotate;
    lightNum++;
#endif
#ifdef AE_LIGHT_2_ENABLE
    lightColor[lightNum] = uLight2Color;
    lightDir[lightNum] = float4(uLight2Dir, 0.0) * uLight2Rotate;
    lightNum++;
#endif
#ifdef AE_LIGHT_3_ENABLE
    lightColor[lightNum] = uLight3Color;
    lightDir[lightNum] = float4(uLight3Dir, 0.0) * uLight3Rotate;
    lightNum++;
#endif
#ifdef AE_LIGHT_4_ENABLE
    lightColor[lightNum] = uLight4Color;
    lightDir[lightNum] = float4(uLight4Dir, 0.0) * uLight4Rotate;
    lightNum++;
#endif
    float3 F0 = mix(float3(F0Base), albedo, float3(uMetallic));
    for (int i = 0; i < lightNum; i++)
    {
        float3 lightDir_1 = fast::normalize(-lightDir[i].xyz);
        float3 h = fast::normalize(lightDir_1 + viewDir);
        float nol = fast::max(0.0, dot(normal, lightDir_1));
        float noh = fast::max(0.0, dot(normal, h));
        float hov = fast::max(0.0, dot(h, viewDir));
        float param_1 = uRoughness;
        float D = GetDGGX(noh, param_1);
        float G = GetGSmith(nov, nol, param_1);
        float3 fresnel = GetFresnel(hov, F0);
        float3 ks = fresnel;
        float3 kd = (float3(1.0) - float3(uMetallic)) * (1.0 - uMetallic);
        float3 param_2 = albedo;
        float3 diffuse = (GetDiffuse(param_2) * nol) * kd;
        float3 specular = fresnel * (D * G);
        float3 color = ((specular + diffuse) * lightColor[i].rgb) * lightColor[i].a;
        colorRes += color;
    }
#endif
    return colorRes;
}

// Enviroment-------------------------------------------------------------------
#ifdef AE_ENVIROMENT_ENABLE
static inline __attribute__((always_inline))
float Atan2(thread const float& x, thread const float& y)
{
    float signx = x < 0.0 ? -1.0 : 1.0;
    return signx * acos(fast::clamp(y / length(float2(x, y)), -1.0, 1.0));
}

static inline __attribute__((always_inline))
float2 DirToPanoramicTexCoords(thread const float3& reflDir, thread const float& rotation)
{
    float param = reflDir.x;
    float param_1 = -reflDir.z;
    float2 uv;
    uv.x = Atan2(param, param_1) - PI / 2.0;
    uv.y = acos(reflDir.y);
    uv = uv / float2(2.0 * PI, PI);
    uv.x += rotation;
    uv.x = fract(uv.x + floor(uv.x) + 1.0);
    return uv;
}

static inline __attribute__((always_inline))
float3 IBLShading(thread const float3& normalBase, thread const float3& normal, thread const float& enviromentNormalInt,
                  texture2d<float> envTexture, sampler envTextureSmplr,
                  thread const float& rotation, constant float& uNormalIntensity,
                  constant float3& u_WorldSpaceCameraPos, thread float3& pos0)
{
    float3 viewDir = fast::normalize(u_WorldSpaceCameraPos - pos0);
    float3 normalEnv = normalBase;
#ifdef AE_NORMALTEX_ENABLE
    normalEnv = mix(float3(0.0, 0.0, 1.0), normal, float3(enviromentNormalInt));
    float3 param_1 = normalBase;
    normalEnv = GetNormal(param_1, normalEnv, uNormalIntensity);
#endif
    float3 reflectDir = fast::normalize(reflect(pos0 - u_WorldSpaceCameraPos, normalEnv));
    float param_2 = rotation;
    float2 uv = DirToPanoramicTexCoords(reflectDir, param_2);
    float3 radiance = envTexture.sample(envTextureSmplr, uv).rgb;
    return radiance;
}

static inline __attribute__((always_inline))
float3 EnviromentColor(thread const float3& normalBase, thread const float3& normal,
                       constant float& uNormalIntensity, constant float3& u_WorldSpaceCameraPos, thread float3& pos0,
                       texture2d<float> uEnviromentMask, sampler uEnviromentMaskSmplr, thread float2& uv0,
                       constant float& uEnviromentNormalInt, texture2d<float> uEnviroment, sampler uEnviromentSmplr,
                       constant float& uRotation, constant float& uEnvRotate, constant float& uEnvExposure,
                       texture2d<float> uEnviromentMask2, sampler uEnviromentMask2Smplr,
                       constant float& uEnviromentNormalInt2, texture2d<float> uEnviroment2, sampler uEnviroment2Smplr,
                       constant float& uRotation2, constant float& uEnvRotate2, constant float& uEnvExposure2)
{
    float3 color = float3(0.0);
    float alpha = uEnviromentMask.sample(uEnviromentMaskSmplr, uv0).r;
    float3 param = normalBase;
    float3 param_1 = normal;
    float param_2 = uEnviromentNormalInt;
    float param_3 = uRotation + uEnvRotate;
    float3 enviromentColor = IBLShading(param, param_1, param_2, uEnviroment, uEnviromentSmplr, param_3, uNormalIntensity, u_WorldSpaceCameraPos, pos0);
    enviromentColor *= alpha * uEnvExposure;
    color += enviromentColor;
#ifdef AE_ENVIROMENT_EXTRA
    alpha = uEnviromentMask2.sample(uEnviromentMask2Smplr, uv0).r;
    float param_4 = uEnviromentNormalInt2;
    float param_5 = uRotation2 + uEnvRotate2;
    enviromentColor = IBLShading(param, param_1, param_4, uEnviroment2, uEnviroment2Smplr, param_5, uNormalIntensity, u_WorldSpaceCameraPos, pos0);
    enviromentColor *= (alpha * uEnvExposure2);
    color += enviromentColor;
#endif
    return color;
}
#endif    // Enviroment----------------------------------------------------------------

static inline __attribute__((always_inline))
float GetFaceSeg(texture2d<float> uFaceSeg, sampler uFaceSegSmplr, thread float2& faceUV, thread const float& uFaceSegDetected,
                 texture2d<float> uTeethSeg, sampler uTeethSegSmplr, thread float2& teethUV, thread const float& uTeethSegDetected)
{
    float weight = 1.0;
#ifdef AE_FACESEG_ENABLE
    float4 maskFace = uFaceSeg.sample(uFaceSegSmplr, faceUV);
    float weightFace = maskFace.r;
    // 0.1, to avoid some basecase at the edge
    float uvFlagFace = 1.0 - step(0.1, faceUV.y);
    weightFace = fast::max(uvFlagFace, weightFace);
    uvFlagFace = step(0.0, faceUV.x);
    float uvFlagFace2 = 1.0 - step(1.0, faceUV.x);
    weightFace = weightFace * uvFlagFace * uvFlagFace2;
    weightFace = fast::max(weightFace, 1.0 - uFaceSegDetected);
    weight = fast::min(weight, weightFace);
#endif
#ifdef AE_TEETHSEG_ENABLE
    float4 maskTeeth = uTeethSeg.sample(uTeethSegSmplr, teethUV);
    float weightTeeth = maskTeeth.r;
    float uvFlagTeeth = step(0.0, teethUV.x);
    float uvFlagTeeth2 = 1.0 - step(1.0, teethUV.x);
    weightTeeth = 1.0 - weightTeeth * uvFlagTeeth * uvFlagTeeth2;
    weightTeeth = fast::max(weightTeeth, 1.0 - uTeethSegDetected);
    weight = fast::min(weight, weightTeeth);
#endif
    return weight;
}

fragment main0_out main0(main0_in in [[stage_in]], constant buffer_t& buffer,
                         texture2d<float> uEnviromentMask [[texture(0)]],
                         texture2d<float> uEnviroment [[texture(1)]],
                         texture2d<float> uEnviromentMask2 [[texture(2)]],
                         texture2d<float> uEnviroment2 [[texture(3)]],
                         texture2d<float> uFaceSeg [[texture(4)]],
                         texture2d<float> uTeethSeg [[texture(5)]],
                         texture2d<float> u_FBOTexture [[texture(6)]],
                         texture2d<float> uBaseTexture [[texture(7)]],
                         texture2d<float> uNormalTexture [[texture(8)]],
                         texture2d<float> uAlbedoTexture [[texture(9)]],
                         texture2d<float> uEmissiveTexture [[texture(10)]],
                         sampler uEnviromentMaskSmplr [[sampler(0)]],
                         sampler uEnviromentSmplr [[sampler(1)]],
                         sampler uEnviromentMask2Smplr [[sampler(2)]],
                         sampler uEnviroment2Smplr [[sampler(3)]],
                         sampler uFaceSegSmplr [[sampler(4)]],
                         sampler uTeethSegSmplr [[sampler(5)]],
                         sampler u_FBOTextureSmplr [[sampler(6)]],
                         sampler uBaseTextureSmplr [[sampler(7)]],
                         sampler uNormalTextureSmplr [[sampler(8)]],
                         sampler uAlbedoTextureSmplr [[sampler(9)]],
                         sampler uEmissiveTextureSmplr [[sampler(10)]])
{
    main0_out out = {};
    float4 srcColor = u_FBOTexture.sample(u_FBOTextureSmplr, in.uv1);
    if (in.normal0.x == 0.0 && in.normal0.y == 0.0 && in.normal0.z == 0.0) {
        out.gl_FragColor = srcColor;
    }
    else
    {
        float4 baseColor = srcColor;
#ifdef AE_BASECOLOR_ENABLE
        float4 colorTex = uBaseTexture.sample(uBaseTextureSmplr, in.uv0);
#ifdef AE_BASETEX_COLORMODE
        colorTex.rgb = colorTex.rgb * buffer.uBaseColor.rgb * buffer.uBaseColor.a;
#else
        colorTex.a = colorTex.r;
        colorTex.rgb = buffer.uBaseColor.rgb * buffer.uBaseColor.a;
#endif
        float3 param = srcColor.rgb;
        float3 param_1 = colorTex.rgb;
        float param_2 = colorTex.a;
        baseColor.rgb = BaseBlend(param, param_1, param_2);
#endif
        float3 normalBase = fast::normalize(float3x3(buffer.uModel[0].xyz, buffer.uModel[1].xyz, buffer.uModel[2].xyz) * in.normal0);
        float3 normal = normalBase;
        float3 normalTex = float3(0.0, 0.0, 1.0);
#ifdef AE_NORMALTEX_ENABLE
        normalTex = fast::normalize((uNormalTexture.sample(uNormalTextureSmplr, in.uv0) * 2.0 - float4(1.0)).rgb);
        normal = GetNormal(normalBase, normalTex. buffer.uNormalIntensity);
#endif
        float3 viewDir = fast::normalize(buffer.u_WorldSpaceCameraPos - in.pos0);
        float3 albedo = (baseColor.rgb * buffer.uAlbedoColor.rgb) * buffer.uAlbedoColor.a;
        float4 alphaAlbedo = float4(0.0, 0.0, 0.0, 1.0);
#ifdef AE_ALBEDOTEX_ENABLE
        alphaAlbedo = uAlbedoTexture.sample(uAlbedoTextureSmplr, in.uv0);
#ifdef AE_ALBEDO_COLORMODE
        albedo = albedo * alphaAlbedo.rgb;
#else
        alphaAlbedo.a = alphaAlbedo.r;
#endif
#endif
        float4 uLight1Color, uLight2Color, uLight3Color, uLight4Color;
        float3 uLight1Dir, uLight2Dir, uLight3Dir, uLight4Dir;
        float4x4 uLight1Rotate, uLight2Rotate, uLight3Rotate, uLight4Rotate;
#ifdef AE_LIGHT_ENABLE
#ifdef AE_LIGHT_1_ENABLE
        uLight1Color = buffer.uLight1Color;
        uLight1Dir = buffer.uLight1Dir;
        uLight1Rotate = buffer.uLight1Rotate;
#endif
#ifdef AE_LIGHT_2_ENABLE
        uLight2Color = buffer.uLight2Color;
        uLight2Dir = buffer.uLight2Dir;
        uLight2Rotate = buffer.uLight2Rotate;
#endif
#ifdef AE_LIGHT_3_ENABLE
        uLight3Color = buffer.uLight3Color;
        uLight3Dir = buffer.uLight3Dir;
        uLight3Rotate = buffer.uLight3Rotate;
#endif
#ifdef AE_LIGHT_4_ENABLE
        uLight4Color = buffer.uLight4Color;
        uLight4Dir = buffer.uLight4Dir;
        uLight4Rotate = buffer.uLight4Rotate;
#endif
#endif
        float3 lightColor = GetBRDF(normal, viewDir, albedo, uLight1Color, uLight1Dir, uLight1Rotate, uLight2Color, uLight2Dir, uLight2Rotate, uLight3Color, uLight3Dir, uLight3Rotate, uLight4Color, uLight4Dir, uLight4Rotate, buffer.uMetallic, buffer.uRoughness);
        float3 color = lightColor;
#ifdef AE_EMISSIVE
        float4 alphaEmission = uEmissiveTexture.sample(uEmissiveTextureSmplr, in.uv0);
#ifdef AE_EMISSIVE_COLORMODE
        color += buffer.uEmissiveColor.rgb * buffer.uEmissiveColor.a * alphaEmission.rgb * alphaEmission.a;
#else
        color += buffer.uEmissiveColor.rgb * buffer.uEmissiveColor.a * alphaEmission.r;
#endif
#endif
        float3 param_3 = baseColor.rgb;
        float param_4 = alphaAlbedo.r;
        color = Blend(param_3, color, param_4);
#ifdef AE_ENVIROMENT_ENABLE
        float uRotation2, uEnvExposure2, uEnviromentNormalInt2, uEnvRotate2, uNormalIntensity;
#ifdef AE_ENVIROMENT_EXTRA
        uRotation2 = buffer.uRotation2;
        uEnvExposure2 = buffer.uEnvExposure2;
        uEnviromentNormalInt2 = buffer.uEnviromentNormalInt2;
        uEnvRotate2 = buffer.uEnvRotate2;
#endif
#ifdef AE_NORMALTEX_ENABLE
        uNormalIntensity = buffer.uNormalIntensity;
#endif
        float3 envColor = EnviromentColor(normalBase, normalTex, uNormalIntensity, buffer.u_WorldSpaceCameraPos, in.pos0, uEnviromentMask, uEnviromentMaskSmplr, in.uv0, buffer.uEnviromentNormalInt, uEnviroment, uEnviromentSmplr, buffer.uRotation, buffer.uEnvRotate, buffer.uEnvExposure, uEnviromentMask2, uEnviromentMask2Smplr, uEnviromentNormalInt2, uEnviroment2, uEnviroment2Smplr, uRotation2, uEnvRotate2, uEnvExposure2);
        float param_5 = 1.0;
        color = EnviromentBlend(color, envColor, param_5);
#endif
        float2 faceUV, teethUV;
        float uFaceSegDetected, uTeethSegDetected;
#ifdef AE_FACESEG_ENABLE
        faceUV = in.faceUV;
        uFaceSegDetected = buffer.uFaceSegDetected;
#endif
#ifdef AE_TEETHSEG_ENABLE
        teethUV = in.teethUV;
        uTeethSegDetected = buffer.uTeethSegDetected;
#endif
        float segWeight = GetFaceSeg(uFaceSeg, uFaceSegSmplr, faceUV, uFaceSegDetected, uTeethSeg, uTeethSegSmplr, teethUV, uTeethSegDetected);
        color = mix(srcColor.rgb, color, float3(buffer.uOpacity * segWeight));
        color = fast::clamp(color, float3(0.0), float3(1.0));
        out.gl_FragColor = float4(color, 1.0);
    }
    return out;
}

