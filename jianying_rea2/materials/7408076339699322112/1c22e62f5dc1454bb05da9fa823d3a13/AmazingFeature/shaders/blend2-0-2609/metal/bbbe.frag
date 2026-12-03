#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

struct main0_out
{
    float4 gl_FragColor [[color(0)]];
};

struct main0_in
{
    float2 uv [[user(uv)]];
    float2 uv0 [[user(uv0)]];
};

fragment main0_out main0(main0_in in [[stage_in]], texture2d<float> inputTexture [[texture(0)]], texture2d<float> blendTexture [[texture(1)]], texture2d<float> blur3Texture [[texture(2)]], texture2d<float> blur4Texture [[texture(3)]], texture2d<float> skinmaskTexture [[texture(4)]], texture2d<float> skinsegTexture [[texture(5)]], sampler inputTextureSmplr [[sampler(0)]], sampler blendTextureSmplr [[sampler(1)]], sampler blur3TextureSmplr [[sampler(2)]], sampler blur4TextureSmplr [[sampler(3)]], sampler skinmaskTextureSmplr [[sampler(4)]], sampler skinsegTextureSmplr [[sampler(5)]])
{
    main0_out out = {};
    float4 oriColor = inputTexture.sample(inputTextureSmplr, in.uv);
    float4 preColor = blendTexture.sample(blendTextureSmplr, in.uv);
    float4 blurColor = blur3Texture.sample(blur3TextureSmplr, in.uv);
    float4 twiceBlurColor = blur4Texture.sample(blur4TextureSmplr, in.uv);
    float4 maskColor = skinmaskTexture.sample(skinmaskTextureSmplr, in.uv);
    float4 skinColor = skinsegTexture.sample(skinsegTextureSmplr, in.uv0);
    float kMin = 1.0 - (preColor.w / (preColor.w + 0.5));
    float smoothArea = (mix(skinColor.w, maskColor.z, step(0.004999999888241291046142578125, maskColor.y)) * skinColor.w) * kMin;
    float smoothIntensity = maskColor.w;
    float3 hColor = ((preColor.xyz - blurColor.xyz) / float3(2.0)) + float3(0.5);
    float3 evenColor = fast::clamp((twiceBlurColor.xyz + (hColor * 2.0)) - float3(1.0), float3(0.0), float3(1.0));
    evenColor = mix(preColor.xyz, evenColor, float3(smoothArea));
    float smoothFactor = mix(0.300000011920928955078125, smoothIntensity - 0.300000011920928955078125, step(0.60000002384185791015625, smoothIntensity));
    evenColor = mix(evenColor, twiceBlurColor.xyz, float3(smoothFactor * smoothArea));
    float finalIntensity = mix(smoothIntensity * 1.66999995708465576171875, 1.0, step(0.60000002384185791015625, smoothIntensity));
    float3 smoothColor = mix(oriColor.xyz, evenColor, float3(finalIntensity));
    out.gl_FragColor = float4(smoothColor, oriColor.w);
    return out;
}

