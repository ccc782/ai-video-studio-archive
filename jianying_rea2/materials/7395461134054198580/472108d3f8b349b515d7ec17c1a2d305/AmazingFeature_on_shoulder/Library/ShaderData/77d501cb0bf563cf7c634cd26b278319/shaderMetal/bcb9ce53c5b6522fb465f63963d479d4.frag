#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

struct buffer_t
{
    float u_opacity;
};

struct main0_out
{
    float4 gl_FragColor [[color(0)]];
};

struct main0_in
{
    float2 uv0 [[user(uv0)]];
};

fragment main0_out main0(main0_in in [[stage_in]], constant buffer_t& buffer, texture2d<float> inputTex [[texture(0)]], texture2d<float> faceTexture [[texture(1)]], texture2d<float> skinTexture [[texture(2)]], texture2d<float> u_Texture [[texture(3)]], sampler inputTexSmplr [[sampler(0)]], sampler faceTextureSmplr [[sampler(1)]], sampler skinTextureSmplr [[sampler(2)]], sampler u_TextureSmplr [[sampler(3)]])
{
    main0_out out = {};
    float4 _19 = inputTex.sample(inputTexSmplr, in.uv0);
    out.gl_FragColor = mix(mix(_19, u_Texture.sample(u_TextureSmplr, in.uv0), float4(skinTexture.sample(skinTextureSmplr, float2(in.uv0.x, 1.0 - in.uv0.y)).w * buffer.u_opacity)), _19, float4(faceTexture.sample(faceTextureSmplr, in.uv0).x));
    return out;
}

