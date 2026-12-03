#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

struct buffer_t
{
    int baseTexHeight;
    int baseTexWidth;
    float effects_adjust_texture;
};

struct main0_out
{
    float4 gl_FragColor [[color(0)]];
};

struct main0_in
{
    float2 uv [[user(uv)]];
};

fragment main0_out main0(main0_in in [[stage_in]], constant buffer_t& buffer, texture2d<float> inputImageTexture [[texture(0)]], texture2d<float> inputImageTextureBlend_9_16 [[texture(1)]], texture2d<float> inputImageTextureBlend_3_4 [[texture(2)]], texture2d<float> inputImageTextureBlend_1_1 [[texture(3)]], texture2d<float> inputImageTextureBlend_4_3 [[texture(4)]], texture2d<float> inputImageTextureBlend_16_9 [[texture(5)]], sampler inputImageTextureSmplr [[sampler(0)]], sampler inputImageTextureBlend_9_16Smplr [[sampler(1)]], sampler inputImageTextureBlend_3_4Smplr [[sampler(2)]], sampler inputImageTextureBlend_1_1Smplr [[sampler(3)]], sampler inputImageTextureBlend_4_3Smplr [[sampler(4)]], sampler inputImageTextureBlend_16_9Smplr [[sampler(5)]])
{
    main0_out out = {};
    float4 _19 = inputImageTexture.sample(inputImageTextureSmplr, in.uv);
    float _32 = float(buffer.baseTexHeight) / float(buffer.baseTexWidth);
    float4 _102;
    if (_32 > 1.55555999279022216796875)
    {
        _102 = inputImageTextureBlend_9_16.sample(inputImageTextureBlend_9_16Smplr, in.uv);
    }
    else
    {
        float4 _103;
        if (_32 > 1.1111099720001220703125)
        {
            _103 = inputImageTextureBlend_3_4.sample(inputImageTextureBlend_3_4Smplr, in.uv);
        }
        else
        {
            float4 _104;
            if (_32 > 0.8888900279998779296875)
            {
                _104 = inputImageTextureBlend_1_1.sample(inputImageTextureBlend_1_1Smplr, in.uv);
            }
            else
            {
                float4 _105;
                if (_32 > 0.625)
                {
                    _105 = inputImageTextureBlend_4_3.sample(inputImageTextureBlend_4_3Smplr, in.uv);
                }
                else
                {
                    _105 = inputImageTextureBlend_16_9.sample(inputImageTextureBlend_16_9Smplr, in.uv);
                }
                _104 = _105;
            }
            _103 = _104;
        }
        _102 = _103;
    }
    out.gl_FragColor = float4(mix(_19, _102, float4(_102.w * buffer.effects_adjust_texture)).xyz, 1.0);
    return out;
}

