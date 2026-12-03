#pragma clang diagnostic ignored "-Wmissing-prototypes"
#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

// --- Uniform Buffer ---
struct buffer_t
{
    float3 u_WorldSpaceCameraPos;
    float4x4 uModel;
    float uOpacity;

#ifdef AE_HIGHLIGHT_ENABLE
    float uHighlightOpacity;
    float uHighlightRoughness;
    float uHighlightMetallic;
    float uHighlightNormalInt;
    float4 uHighlightColor;
    float3 uHighlightDir;
#endif

#ifdef AE_SEQUIN_ENABLE
    float uSequinOpacity;
    float uSequinRoughness;
    float uSequinMetallic;
    float uSequinNormalInt;
    float4 uSequinColor;
    float3 uSequinPos;
#endif

#ifdef AE_LIP_ENABLE
    float uLipOpacity;
    float uUpperEnvExposure;
    float uUpperEnvNormalInt;
    float uUpperEnvRotate;
    float uLowerEnvExposure;
    float uLowerEnvNormalInt;
    float uLowerEnvRotate;
#endif

#ifdef AE_MASK_ENABLE
    float uMaskOpacity;
    float3 uMaskColor;
#endif

#ifdef AE_FACESEG_ENABLE
    float uFaceSegDetected;
#endif

#ifdef AE_TEETHSEG_ENABLE
    float uTeethSegDetected;
#endif
};

// --- Inputs/Outputs ---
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

// Constants
constant float fresnelPow = 5.0;
constant float PI = 3.141592653;
constant float F0Base = 0.04;


// --- Blend Mode Helpers (Eye_part Style) ---

static inline __attribute__((always_inline))
float3 BlendScreen(float3 base, float3 blend) {
    return float3(1.0) - ((float3(1.0) - base) * (float3(1.0) - blend));
}

static inline __attribute__((always_inline))
float3 BlendScreen(float3 base, float3 blend, float opacity) {
    return (BlendScreen(base, blend) * opacity + base * (1.0 - opacity));
}

static inline __attribute__((always_inline))
float3 BlendAdd(float3 base, float3 blend) {
    return min(base + blend, float3(1.0));
}

static inline __attribute__((always_inline))
float3 BlendAdd(float3 base, float3 blend, float opacity) {
    return (BlendAdd(base, blend) * opacity + base * (1.0 - opacity));
}

static inline __attribute__((always_inline))
float3 BlendMultiply(float3 base, float3 blend) {
    return base * blend;
}

static inline __attribute__((always_inline))
float3 BlendMultiply(float3 base, float3 blend, float opacity) {
    return (BlendMultiply(base, blend) * opacity + base * (1.0 - opacity));
}

static inline __attribute__((always_inline))
float BlendOverlay(float base, float blend) {
    return base < 0.5 ? (2.0 * base * blend) : (1.0 - 2.0 * (1.0 - base) * (1.0 - blend));
}

static inline __attribute__((always_inline))
float3 BlendOverlay(float3 base, float3 blend) {
    return float3(BlendOverlay(base.x, blend.x), BlendOverlay(base.y, blend.y), BlendOverlay(base.z, blend.z));
}

static inline __attribute__((always_inline))
float3 BlendOverlay(float3 base, float3 blend, float opacity) {
    return (BlendOverlay(base, blend) * opacity + base * (1.0 - opacity));
}

static inline __attribute__((always_inline))
float BlendSoftLight(float base, float blend) {
    return (blend < 0.5) ? (2.0 * base * blend + base * base * (1.0 - 2.0 * blend)) : (sqrt(base) * (2.0 * blend - 1.0) + 2.0 * base * (1.0 - blend));
}

static inline __attribute__((always_inline))
float3 BlendSoftLight(float3 base, float3 blend) {
    return float3(BlendSoftLight(base.x, blend.x), BlendSoftLight(base.y, blend.y), BlendSoftLight(base.z, blend.z));
}

static inline __attribute__((always_inline))
float3 BlendSoftLight(float3 base, float3 blend, float opacity) {
    return (BlendSoftLight(base, blend) * opacity + base * (1.0 - opacity));
}

static inline __attribute__((always_inline))
float3 BlendAverage(float3 base, float3 blend) {
    return (base + blend) * 0.5;
}

static inline __attribute__((always_inline))
float3 BlendAverage(float3 base, float3 blend, float opacity) {
    return (BlendAverage(base, blend) * opacity + base * (1.0 - opacity));
}

static inline __attribute__((always_inline))
float BlendColorBurn(float base, float blend) {
    return (blend == 0.0) ? blend : max((1.0 - ((1.0 - base) / blend)), 0.0);
}

static inline __attribute__((always_inline))
float3 BlendColorBurn(float3 base, float3 blend) {
    return float3(BlendColorBurn(base.x, blend.x), BlendColorBurn(base.y, blend.y), BlendColorBurn(base.z, blend.z));
}

static inline __attribute__((always_inline))
float3 BlendColorBurn(float3 base, float3 blend, float opacity) {
    return (BlendColorBurn(base, blend) * opacity + base * (1.0 - opacity));
}

static inline __attribute__((always_inline))
float BlendColorDodge(float base, float blend) {
    return (blend == 1.0) ? blend : min(base / (1.0 - blend), 1.0);
}

static inline __attribute__((always_inline))
float3 BlendColorDodge(float3 base, float3 blend) {
    return float3(BlendColorDodge(base.x, blend.x), BlendColorDodge(base.y, blend.y), BlendColorDodge(base.z, blend.z));
}

static inline __attribute__((always_inline))
float3 BlendColorDodge(float3 base, float3 blend, float opacity) {
    return (BlendColorDodge(base, blend) * opacity + base * (1.0 - opacity));
}

static inline __attribute__((always_inline))
float BlendDarken(float base, float blend) {
    return min(blend, base);
}

static inline __attribute__((always_inline))
float3 BlendDarken(float3 base, float3 blend) {
    return float3(BlendDarken(base.x, blend.x), BlendDarken(base.y, blend.y), BlendDarken(base.z, blend.z));
}

static inline __attribute__((always_inline))
float3 BlendDarken(float3 base, float3 blend, float opacity) {
    return (BlendDarken(base, blend) * opacity + base * (1.0 - opacity));
}

static inline __attribute__((always_inline))
float3 BlendDifference(float3 base, float3 blend) {
    return abs(base - blend);
}

static inline __attribute__((always_inline))
float3 BlendDifference(float3 base, float3 blend, float opacity) {
    return (BlendDifference(base, blend) * opacity + base * (1.0 - opacity));
}

static inline __attribute__((always_inline))
float3 BlendExclusion(float3 base, float3 blend) {
    return base + blend - 2.0 * base * blend;
}

static inline __attribute__((always_inline))
float3 BlendExclusion(float3 base, float3 blend, float opacity) {
    return (BlendExclusion(base, blend) * opacity + base * (1.0 - opacity));
}

static inline __attribute__((always_inline))
float BlendLighten(float base, float blend) {
    return max(blend, base);
}

static inline __attribute__((always_inline))
float3 BlendLighten(float3 base, float3 blend) {
    return float3(BlendLighten(base.x, blend.x), BlendLighten(base.y, blend.y), BlendLighten(base.z, blend.z));
}

static inline __attribute__((always_inline))
float3 BlendLighten(float3 base, float3 blend, float opacity) {
    return (BlendLighten(base, blend) * opacity + base * (1.0 - opacity));
}

static inline __attribute__((always_inline))
float BlendLinearDodge(float base, float blend) {
    return min(base + blend, 1.0);
}

static inline __attribute__((always_inline))
float3 BlendLinearDodge(float3 base, float3 blend) {
    return min(base + blend, float3(1.0));
}

static inline __attribute__((always_inline))
float3 BlendLinearDodge(float3 base, float3 blend, float opacity) {
    return (BlendLinearDodge(base, blend) * opacity + base * (1.0 - opacity));
}

// --- Specific Blends (Highlight, Sequin, Mask, Lip) ---

#ifdef AE_HIGHLIGHT_ENABLE
static inline __attribute__((always_inline))
float3 HighlightBlend(float3 base, float3 blend, float alpha) {
    blend = fast::clamp(blend, float3(0.0), float3(1.0));
    float3 color = mix(base, blend, alpha);
#ifdef AE_HIGHLIGHT_BLENDMODE_SCREEN
    color = BlendScreen(base, blend, alpha);
#endif
#ifdef AE_HIGHLIGHT_BLENDMODE_ADD
    color = BlendAdd(base, blend, alpha);
#endif
#ifdef AE_HIGHLIGHT_BLENDMODE_MULTIPLAY
    color = BlendMultiply(base, blend, alpha);
#endif
#ifdef AE_HIGHLIGHT_BLENDMODE_OVERLAY
    color = BlendOverlay(base, blend, alpha);
#endif
#ifdef AE_HIGHLIGHT_BLENDMODE_SOFTLIGHT
    color = BlendSoftLight(base, blend, alpha);
#endif
#ifdef AE_HIGHLIGHT_BLENDMODE_AVERAGE
    color = BlendAverage(base, blend, alpha);
#endif
#ifdef AE_HIGHLIGHT_BLENDMODE_COLORBURN
    color = BlendColorBurn(base, blend, alpha);
#endif
#ifdef AE_HIGHLIGHT_BLENDMODE_COLORDODGE
    color = BlendColorDodge(base, blend, alpha);
#endif
#ifdef AE_HIGHLIGHT_BLENDMODE_DARKEN
    color = BlendDarken(base, blend, alpha);
#endif
#ifdef AE_HIGHLIGHT_BLENDMODE_DIFFERENCE
    color = BlendDifference(base, blend, alpha);
#endif
#ifdef AE_HIGHLIGHT_BLENDMODE_EXCLUSION
    color = BlendExclusion(base, blend, alpha);
#endif
#ifdef AE_HIGHLIGHT_BLENDMODE_LIGHTEN
    color = BlendLighten(base, blend, alpha);
#endif
#ifdef AE_HIGHLIGHT_BLENDMODE_LINEARDODGE
    color = BlendLinearDodge(base, blend, alpha);
#endif
    return color;
}
#endif

#ifdef AE_SEQUIN_ENABLE
static inline __attribute__((always_inline))
float3 SequinBlend(float3 base, float3 blend, float alpha) {
    blend = fast::clamp(blend, float3(0.0), float3(1.0));
    float3 color = mix(base, blend, alpha);
#ifdef AE_SEQUIN_BLENDMODE_SCREEN
    color = BlendScreen(base, blend, alpha);
#endif
#ifdef AE_SEQUIN_BLENDMODE_ADD
    color = BlendAdd(base, blend, alpha);
#endif
#ifdef AE_SEQUIN_BLENDMODE_MULTIPLAY
    color = BlendMultiply(base, blend, alpha);
#endif
#ifdef AE_SEQUIN_BLENDMODE_OVERLAY
    color = BlendOverlay(base, blend, alpha);
#endif
#ifdef AE_SEQUIN_BLENDMODE_SOFTLIGHT
    color = BlendSoftLight(base, blend, alpha);
#endif
#ifdef AE_SEQUIN_BLENDMODE_AVERAGE
    color = BlendAverage(base, blend, alpha);
#endif
#ifdef AE_SEQUIN_BLENDMODE_COLORBURN
    color = BlendColorBurn(base, blend, alpha);
#endif
#ifdef AE_SEQUIN_BLENDMODE_COLORDODGE
    color = BlendColorDodge(base, blend, alpha);
#endif
#ifdef AE_SEQUIN_BLENDMODE_DARKEN
    color = BlendDarken(base, blend, alpha);
#endif
#ifdef AE_SEQUIN_BLENDMODE_DIFFERENCE
    color = BlendDifference(base, blend, alpha);
#endif
#ifdef AE_SEQUIN_BLENDMODE_EXCLUSION
    color = BlendExclusion(base, blend, alpha);
#endif
#ifdef AE_SEQUIN_BLENDMODE_LIGHTEN
    color = BlendLighten(base, blend, alpha);
#endif
#ifdef AE_SEQUIN_BLENDMODE_LINEARDODGE
    color = BlendLinearDodge(base, blend, alpha);
#endif
    return color;
}
#endif

#ifdef AE_MASK_ENABLE
static inline __attribute__((always_inline))
float3 MaskBlend(float3 base, float3 blend, float alpha) {
    blend = fast::clamp(blend, float3(0.0), float3(1.0));
    float3 color = mix(base, blend, alpha);
#ifdef AE_MASK_BLENDMODE_SCREEN
    color = BlendScreen(base, blend, alpha);
#endif
#ifdef AE_MASK_BLENDMODE_ADD
    color = BlendAdd(base, blend, alpha);
#endif
#ifdef AE_MASK_BLENDMODE_MULTIPLAY
    color = BlendMultiply(base, blend, alpha);
#endif
#ifdef AE_MASK_BLENDMODE_OVERLAY
    color = BlendOverlay(base, blend, alpha);
#endif
#ifdef AE_MASK_BLENDMODE_SOFTLIGHT
    color = BlendSoftLight(base, blend, alpha);
#endif
#ifdef AE_MASK_BLENDMODE_AVERAGE
    color = BlendAverage(base, blend, alpha);
#endif
#ifdef AE_MASK_BLENDMODE_COLORBURN
    color = BlendColorBurn(base, blend, alpha);
#endif
#ifdef AE_MASK_BLENDMODE_COLORDODGE
    color = BlendColorDodge(base, blend, alpha);
#endif
#ifdef AE_MASK_BLENDMODE_DARKEN
    color = BlendDarken(base, blend, alpha);
#endif
#ifdef AE_MASK_BLENDMODE_DIFFERENCE
    color = BlendDifference(base, blend, alpha);
#endif
#ifdef AE_MASK_BLENDMODE_EXCLUSION
    color = BlendExclusion(base, blend, alpha);
#endif
#ifdef AE_MASK_BLENDMODE_LIGHTEN
    color = BlendLighten(base, blend, alpha);
#endif
#ifdef AE_MASK_BLENDMODE_LINEARDODGE
    color = BlendLinearDodge(base, blend, alpha);
#endif
    return color;
}
#endif

#ifdef AE_LIP_ENABLE
static inline __attribute__((always_inline))
float3 LipBlend(float3 base, float3 blend, float alpha) {
    blend = fast::clamp(blend, float3(0.0), float3(1.0));
    float3 color = base * (1.0 - alpha) + blend * alpha;
#ifdef AE_LIP_BLENDMODE_SCREEN
    color = BlendScreen(base, blend, alpha);
#endif
#ifdef AE_LIP_BLENDMODE_ADD
    color = BlendAdd(base, blend, alpha);
#endif
#ifdef AE_LIP_BLENDMODE_MULTIPLAY
    color = BlendMultiply(base, blend, alpha);
#endif
#ifdef AE_LIP_BLENDMODE_OVERLAY
    color = BlendOverlay(base, blend, alpha);
#endif
#ifdef AE_LIP_BLENDMODE_SOFTLIGHT
    color = BlendSoftLight(base, blend, alpha);
#endif
#ifdef AE_LIP_BLENDMODE_AVERAGE
    color = BlendAverage(base, blend, alpha);
#endif
#ifdef AE_LIP_BLENDMODE_COLORBURN
    color = BlendColorBurn(base, blend, alpha);
#endif
#ifdef AE_LIP_BLENDMODE_COLORDODGE
    color = BlendColorDodge(base, blend, alpha);
#endif
#ifdef AE_LIP_BLENDMODE_DARKEN
    color = BlendDarken(base, blend, alpha);
#endif
#ifdef AE_LIP_BLENDMODE_DIFFERENCE
    color = BlendDifference(base, blend, alpha);
#endif
#ifdef AE_LIP_BLENDMODE_EXCLUSION
    color = BlendExclusion(base, blend, alpha);
#endif
#ifdef AE_LIP_BLENDMODE_LIGHTEN
    color = BlendLighten(base, blend, alpha);
#endif
#ifdef AE_LIP_BLENDMODE_LINEARDODGE
    color = BlendLinearDodge(base, blend, alpha);
#endif
    return color;
}
#endif

// --- Math & BRDF Utilities ---

static inline __attribute__((always_inline))
float3x3 GetRotation(float3 vecAft) {
    float3 rotateAxis = fast::normalize(float3(-vecAft.y, vecAft.x, 0.0));
    float cosAngle = vecAft.z;
    float sinAngle = sin(acos(cosAngle));
    float3x3 rotate;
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

static inline __attribute__((always_inline))
float3 GetNormal(float3 normalBase, float3 normalTex, float normalInt) {
    float3x3 rotate = GetRotation(normalBase);
    return fast::normalize(mix(float3(0.0, 0.0, 1.0), normalTex, normalInt) * rotate);
}

#ifdef AE_HIGHLIGHT_ENABLE
static inline __attribute__((always_inline))
float3 GetFresnel(float hov, float3 F0) {
    return F0 + (float3(1.0) - F0) * pow((1.0 - hov), fresnelPow);
}

static inline __attribute__((always_inline))
float GetDGGX(float noh, float roughness) {
    float r2 = roughness * roughness;
    float r4 = r2 * r2;
    float nhGGX = noh * noh * (r4 - 1.0) + 1.0;
    nhGGX = max(nhGGX, 0.001);
    float D = r4 / (PI * nhGGX * nhGGX);
    return D;
}

static inline __attribute__((always_inline))
float GetGSmith(float nov, float nol, float roughness) {
    float r2 = roughness + 1.0;
    float r4 = r2 * r2 / 8.0;
    float nvSmith = nov / (nov * (1.0 - r4) + r4 + 0.001);
    float nlSmith = nol / (nol * (1.0 - r4) + r4 + 0.001);
    float G = nvSmith * nlSmith;
    return G;
}

static inline __attribute__((always_inline))
float3 GetHighlightBRDF(float3 normalBase, float3 normalTex, float3 view, float3 albedo, constant buffer_t& buffer) {
#ifdef AE_NORMALTEX_ENABLE
    float3 normal = GetNormal(normalBase, normalTex, buffer.uHighlightNormalInt);
#else
    float3 normal = normalBase;
#endif
    float3 light = fast::normalize(-buffer.uHighlightDir);
    float3 h = fast::normalize(light + view);

    float nov = max(0.0, dot(normal, view));
    float nol = max(0.0, dot(normal, light));
    float noh = max(0.0, dot(normal, h));
    float hov = max(0.0, dot(h, view));
    float D = GetDGGX(noh, buffer.uHighlightRoughness);
    float G = GetGSmith(nov, nol, buffer.uHighlightRoughness);
    float3 F0 = mix(float3(F0Base), albedo, buffer.uHighlightMetallic);
    float3 fresnel = GetFresnel(hov, F0);
    // vec3 ks = fresnel; // unused in GLSL logic explicitly
    float3 kd = (float3(1.0) - buffer.uHighlightMetallic) * (1.0 - buffer.uHighlightMetallic);
    float3 diffuse = albedo / PI * nol * kd;
    float3 specular = D * G * fresnel;
    return (specular + diffuse) * buffer.uHighlightColor.rgb;
}
#endif

#ifdef AE_SEQUIN_ENABLE
static inline __attribute__((always_inline))
float3 Square(float3 v) {
    return float3(v.x * v.x, v.y * v.y, v.z * v.z);
}

static inline __attribute__((always_inline))
float D_GGX(float roughness, float NoH) {
    float a = roughness * roughness;
    float a2 = a * a;
    float d = (NoH * a2 - NoH) * NoH + 1.0;
    return a2 / (PI * d * d);
}

static inline __attribute__((always_inline))
float Vis_Smith(float roughness, float NoV, float NoL) {
    float a = roughness * roughness;
    float a2 = a * a;

    float Vis_SmithV = NoV + sqrt(NoV * (NoV - NoV * a2) + a2);
    float Vis_SmithL = NoL + sqrt(NoL * (NoL - NoL * a2) + a2);
    return 1.0 / (Vis_SmithV * Vis_SmithL);
}

static inline __attribute__((always_inline))
float3 F_Fresnel(float3 specular, float VoH) {
    float3 specularSqrt = sqrt(fast::clamp(float3(0, 0, 0), float3(0.99, 0.99, 0.99), specular));
    float3 n = (1.0 + specularSqrt) / (1.0 - specularSqrt);
    float3 g = sqrt(n * n + VoH * VoH - 1.0);
    return 0.5 * Square((g - VoH) / (g + VoH)) * (1.0 + Square(((g + VoH) * VoH - 1.0) / ((g - VoH) * VoH + 1.0)));
}

static inline __attribute__((always_inline))
float3 GetSequinBRDF(float3 normalBase, float3 normalTex, float3 light, float3 specular, constant buffer_t& buffer) {
#ifdef AE_NORMALTEX_ENABLE
    float3 normal = GetNormal(normalBase, normalTex, buffer.uSequinNormalInt);
#else
    float3 normal = normalBase;
#endif
    float3 view = normal;
    float3 h = fast::normalize(view + light);

    float VoH = dot(view, h);
    float NoV = dot(normal, view);
    float NoL = dot(normal, light);
    float NoH = dot(normal, h);
    float D = D_GGX(buffer.uSequinRoughness, NoH);
    float3 F = F_Fresnel(specular, VoH);
    float V = Vis_Smith(buffer.uSequinRoughness, NoV, NoL);
    return F * V * D * fast::clamp(dot(light, normal), 0.0, 1.0);
}

static inline __attribute__((always_inline))
float3 RGBtoHCV(float3 rgb) {
    float4 p = (rgb.g < rgb.b) ? float4(rgb.bg, -1.0, 2.0 / 3.0) : float4(rgb.gb, 0.0, -1.0 / 3.0);
    float4 q = (rgb.r < p.x) ? float4(p.xyw, rgb.r) : float4(rgb.r, p.yzx);
    float c = q.x - min(q.w, q.y);
    float h = abs((q.w - q.y) / (6.0 * c + 1e-7) + q.z);
    float v = q.x;
    return float3(h, c, v);
}

static inline __attribute__((always_inline))
float3 RGBToHSL(float3 rgb) {
    float3 hcv = RGBtoHCV(rgb);
    float lum = hcv.z - hcv.y * 0.5;
    float sat = hcv.y / (1.0 - abs(2.0 * lum - 1.0) + 1e-7);
    return float3(hcv.x, sat, lum);
}

static inline __attribute__((always_inline))
float3 HUEtoRGB(float hue) {
    float r = abs(6.0 * hue - 3.0) - 1.0;
    float g = 2.0 - abs(6.0 * hue - 2.0);
    float b = 2.0 - abs(6.0 * hue - 4.0);
    return fast::clamp(float3(r, g, b), 0.0, 1.0);
}

static inline __attribute__((always_inline))
float3 HSLToRGB(float3 hsl) {
    float3 rgb = HUEtoRGB(hsl.x);
    float c = (1.0 - abs(2.0 * hsl.z - 1.0)) * hsl.y;
    rgb = (rgb - 0.5) * c + hsl.z;
    return rgb;
}

static inline __attribute__((always_inline))
float3 darkOpt(float3 src, float3 dst, float xth, float ymin) {
    float3 shsl = RGBToHSL(src);
    float3 dhsl = RGBToHSL(dst);
    float w = ymin + (1.0 - ymin) * smoothstep(0.0, xth, shsl.z); // shsl.b in GLSL is Z here
    float L = shsl.z * (1.0 - w) + dhsl.z * w;
    float3 dst2 = HSLToRGB(float3(dhsl.x, dhsl.y, L));
    return dst2;
}
#endif

// --- Environment Utilities ---

static inline __attribute__((always_inline))
float Atan2(float x, float y) {
    float signx = x < 0.0 ? -1.0 : 1.0;
    return signx * acos(clamp(y / length(float2(x, y)), -1.0, 1.0));
}

static inline __attribute__((always_inline))
float2 DirToPanoramicTexCoords(float3 reflDir, float rotation) {
    float2 uv;
    uv.x = Atan2(reflDir.x, -reflDir.z) - PI / 2.0;
    uv.y = acos(reflDir.y);
    uv = uv / float2(2.0 * PI, PI);
    uv.x += rotation;
    uv.x = fract(uv.x + floor(uv.x) + 1.0);
    return uv;
}

static inline __attribute__((always_inline))
float3 IBLShading(float3 normalBase, float3 normalTex, float3 viewDir, float envNormalInt, texture2d<float> envTexture, sampler envSampler, float rotation) {
    float3 normal = GetNormal(normalBase, normalTex, envNormalInt);
    float3 reflectDir = fast::normalize(reflect(-viewDir, normal));
    float2 uv = DirToPanoramicTexCoords(reflectDir, rotation);
    return envTexture.sample(envSampler, uv).rgb;
}

#ifdef AE_LIP_ENABLE
static inline __attribute__((always_inline))
float3 GetLipEnvColor(float3 normalBase, float3 normalTex, float3 viewDir, float2 uv0,
                      texture2d<float> uUpperEnvTexture, sampler uUpperEnvTextureSmplr,
                      texture2d<float> uUpperEnvMask, sampler uUpperEnvMaskSmplr,
                      texture2d<float> uLowerEnvTexture, sampler uLowerEnvTextureSmplr,
                      texture2d<float> uLowerEnvMask, sampler uLowerEnvMaskSmplr,
                      constant buffer_t& buffer)
{
    float3 color = float3(0.0);
    float alpha = uUpperEnvMask.sample(uUpperEnvMaskSmplr, uv0).r;
    float3 envColor = IBLShading(normalBase, normalTex, viewDir, buffer.uUpperEnvNormalInt, uUpperEnvTexture, uUpperEnvTextureSmplr, buffer.uUpperEnvRotate);
    envColor *= alpha * buffer.uUpperEnvExposure;
    color += envColor;
    
    alpha = uLowerEnvMask.sample(uLowerEnvMaskSmplr, uv0).r;
    envColor = IBLShading(normalBase, normalTex, viewDir, buffer.uLowerEnvNormalInt, uLowerEnvTexture, uLowerEnvTextureSmplr, buffer.uLowerEnvRotate);
    envColor *= alpha * buffer.uLowerEnvExposure;
    color += envColor;
    
    return color;
}
#endif

// --- Segmentation Utility ---

static inline __attribute__((always_inline))
float GetFaceSeg(main0_in in, 
                 constant buffer_t& buffer,
#ifdef AE_FACESEG_ENABLE
                 texture2d<float> uFaceSeg, sampler uFaceSegSmplr,
#endif
#ifdef AE_TEETHSEG_ENABLE
                 texture2d<float> uTeethSeg, sampler uTeethSegSmplr,
#endif
                 bool dummy // avoid parameter pack issues if macros are off
)
{
    float weight = 1.0;
#ifdef AE_FACESEG_ENABLE
    float4 maskFace = uFaceSeg.sample(uFaceSegSmplr, in.faceUV);
    float weightFace = maskFace.r;
    float uvFlagFace = 1.0 - step(0.1, in.faceUV.y);
    weightFace = max(uvFlagFace, weightFace);
    uvFlagFace = step(0.0, in.faceUV.x);
    float uvFlagFace2 = 1.0 - step(1.0, in.faceUV.x);
    weightFace = weightFace * uvFlagFace * uvFlagFace2;
    weightFace = max(weightFace, 1.0 - buffer.uFaceSegDetected);
    weight = min(weight, weightFace);
#endif

#ifdef AE_TEETHSEG_ENABLE
    float4 maskTeeth = uTeethSeg.sample(uTeethSegSmplr, in.teethUV);
    float weightTeeth = maskTeeth.r;
    float uvFlagTeeth = step(0.0, in.teethUV.x);
    float uvFlagTeeth2 = 1.0 - step(1.0, in.teethUV.x);
    weightTeeth = 1.0 - weightTeeth * uvFlagTeeth * uvFlagTeeth2;
    weightTeeth = max(weightTeeth, 1.0 - buffer.uTeethSegDetected);
    weight = min(weight, weightTeeth);
#endif
    return weight;
}

// --- Main Fragment ---

fragment main0_out main0(
    main0_in in [[stage_in]],    
    texture2d<float> u_FBOTexture [[texture(0)]],
    sampler u_FBOTextureSmplr [[sampler(0)]],
    
#ifdef AE_MASK_ENABLE
    texture2d<float> uMaskTexture [[texture(1)]],
    sampler uMaskTextureSmplr [[sampler(1)]],
#endif
    
#ifdef AE_NORMALTEX_ENABLE
    texture2d<float> uNormalTexture [[texture(2)]],
    sampler uNormalTextureSmplr [[sampler(2)]],
#endif
    
#ifdef AE_LIP_ENABLE
    texture2d<float> uUpperEnvTexture [[texture(3)]],
    sampler uUpperEnvTextureSmplr [[sampler(3)]],
    texture2d<float> uUpperEnvMask [[texture(4)]],
    sampler uUpperEnvMaskSmplr [[sampler(4)]],
    texture2d<float> uLowerEnvTexture [[texture(5)]],
    sampler uLowerEnvTextureSmplr [[sampler(5)]],
    texture2d<float> uLowerEnvMask [[texture(6)]],
    sampler uLowerEnvMaskSmplr [[sampler(6)]],
#endif

#ifdef AE_HIGHLIGHT_ENABLE
    texture2d<float> uHighlightMask [[texture(7)]],
    sampler uHighlightMaskSmplr [[sampler(7)]],
#endif

#ifdef AE_SEQUIN_ENABLE
    texture2d<float> uSequinMask [[texture(8)]],
    sampler uSequinMaskSmplr [[sampler(8)]],
#endif

#ifdef AE_FACESEG_ENABLE
    texture2d<float> uFaceSeg [[texture(9)]],
    sampler uFaceSegSmplr [[sampler(9)]],
#endif

#ifdef AE_TEETHSEG_ENABLE
    texture2d<float> uTeethSeg [[texture(10)]],
    sampler uTeethSegSmplr [[sampler(10)]],
#endif
    constant buffer_t& buffer [[buffer(0)]]
)
{
    main0_out out = {};

    float4 src = u_FBOTexture.sample(u_FBOTextureSmplr, in.uv1);
    
    // Check for zero normal (background/invalid pixel check)
    if (in.normal0.x == 0.0 && in.normal0.y == 0.0 && in.normal0.z == 0.0) {
        out.gl_FragColor = src;
        return out;
    }

    float3 baseColor = src.rgb;
    
#ifdef AE_MASK_ENABLE
    float4 maskTex = uMaskTexture.sample(uMaskTextureSmplr, in.uv0) * buffer.uMaskOpacity;
    #ifdef AE_MASK_USE_CUSTOM_COLOR
        maskTex.rgb = buffer.uMaskColor;
    #else
        float nz = (step(0.0, -maskTex.a) * 0.000001) + maskTex.a;
        maskTex.rgb = fast::clamp(maskTex.rgb / nz, float3(0.0), float3(1.0));
    #endif
    baseColor = MaskBlend(src.rgb, maskTex.rgb, maskTex.a);
#endif

    float3 viewDir = fast::normalize(buffer.u_WorldSpaceCameraPos - in.pos0);
    float3 normalBase = fast::normalize(float3x3(buffer.uModel[0].xyz, buffer.uModel[1].xyz, buffer.uModel[2].xyz) * in.normal0);
    float3 normalTex = float3(0.0, 0.0, 1.0);
    
#ifdef AE_NORMALTEX_ENABLE
    normalTex = fast::normalize((uNormalTexture.sample(uNormalTextureSmplr, in.uv0).rgb * 2.0) - 1.0);
#endif

    float3 finalColor = baseColor;
    float3 lightColor = float3(0.0);
    float lightOpacity = 0.0;

#ifdef AE_SEQUIN_ENABLE
    float3 specular = baseColor * mix(float3(1.0), buffer.uSequinColor.rgb, buffer.uSequinMetallic);
    lightColor = GetSequinBRDF(normalBase, normalTex, fast::normalize(buffer.uSequinPos - in.pos0), specular, buffer) * buffer.uSequinColor.a;
    lightOpacity = uSequinMask.sample(uSequinMaskSmplr, in.uv0).r * buffer.uSequinOpacity;
    lightColor = SequinBlend(finalColor, lightColor, lightOpacity);
    finalColor = darkOpt(finalColor, lightColor, 0.65, 0.4);
#endif

#ifdef AE_HIGHLIGHT_ENABLE
    lightColor = GetHighlightBRDF(normalBase, normalTex, viewDir, baseColor * buffer.uHighlightColor.rgb, buffer) * buffer.uHighlightColor.a;
    lightOpacity = uHighlightMask.sample(uHighlightMaskSmplr, in.uv0).r * buffer.uHighlightOpacity;
    finalColor = HighlightBlend(finalColor, lightColor, lightOpacity);
#endif

#ifdef AE_LIP_ENABLE
    float3 envColor = GetLipEnvColor(normalBase, normalTex, viewDir, in.uv0,
                                     uUpperEnvTexture, uUpperEnvTextureSmplr,
                                     uUpperEnvMask, uUpperEnvMaskSmplr,
                                     uLowerEnvTexture, uLowerEnvTextureSmplr,
                                     uLowerEnvMask, uLowerEnvMaskSmplr,
                                     buffer);
    finalColor = LipBlend(finalColor, envColor, 1.0 * buffer.uLipOpacity);
#endif

    // Calculate segmentation weight
    float segWeight = GetFaceSeg(in, buffer
    #ifdef AE_FACESEG_ENABLE
        , uFaceSeg, uFaceSegSmplr
    #endif
    #ifdef AE_TEETHSEG_ENABLE
        , uTeethSeg, uTeethSegSmplr
    #endif
        , true
    );

    finalColor = mix(src.rgb, finalColor, buffer.uOpacity * segWeight);
    out.gl_FragColor = float4(fast::clamp(finalColor, float3(0.0), float3(1.0)), 1.0) * src.a;
    
    return out;
}