#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

struct buffer_t
{
    int blurRadius;
    float uTimeStamp;
    float uScanLineJitter_y;
    float uScanLineJitter_x;
    float uHorizontalShake;
    int inputType;
    int imageWidth;
    int imageHeight;
    float2 blurStep;
    float scalePercent;
    float mixturePercent;
    float shanheiValue;
};

struct main0_out
{
    float4 gl_FragColor [[color(0)]];
};

struct main0_in
{
    float2 uv0 [[user(uv0)]];
};

fragment main0_out main0(main0_in in [[stage_in]], constant buffer_t& buffer, texture2d<float> inputImageTexture [[texture(0)]], texture2d<float> oriTexture [[texture(1)]], sampler inputImageTextureSmplr [[sampler(0)]], sampler oriTextureSmplr [[sampler(1)]])
{
    main0_out out = {};
    float4 _244 = inputImageTexture.sample(inputImageTextureSmplr, in.uv0);
    float4 _249 = oriTexture.sample(oriTextureSmplr, in.uv0);
    if (buffer.inputType == 2)
    {
        float _366 = fma(fract(sin(dot(float2(in.uv0.y, buffer.uTimeStamp), float2(12.98980045318603515625, 78.233001708984375))) * 43758.546875), 2.0, -1.0);
        float2 _415 = mix(in.uv0, float2(fast::clamp(fma(fract(sin(dot(float2(buffer.uTimeStamp, 2.0), float2(12.98980045318603515625, 78.233001708984375))) * 43758.546875) - 0.5, buffer.uHorizontalShake, fma(_366, step(buffer.uScanLineJitter_y, abs(_366)) * buffer.uScanLineJitter_x, in.uv0.x)), 0.0, 0.99989998340606689453125), in.uv0.y), float2(0.20000000298023223876953125));
        float2 _455 = buffer.blurStep / float2(float(buffer.imageWidth), float(buffer.imageHeight));
        float4 _538;
        float _539;
        _539 = 1.0;
        _538 = inputImageTexture.sample(inputImageTextureSmplr, _415) * 1.0;
        for (int _537 = 1; _537 <= buffer.blurRadius; )
        {
            float _472 = float(_537);
            float _531 = exp(_472 * (-0.0044642859138548374176025390625));
            _539 = fma(_531, 2.0, _539);
            _538 = (_538 + (inputImageTexture.sample(inputImageTextureSmplr, (_415 + (_455 * _472))) * _531)) + (inputImageTexture.sample(inputImageTextureSmplr, (_415 + (_455 * float(-_537)))) * _531);
            _537++;
            continue;
        }
        out.gl_FragColor = _538 / float4(_539);
    }
    else
    {
        if (buffer.inputType == 3)
        {
            out.gl_FragColor = mix(_244, oriTexture.sample(oriTextureSmplr, (((in.uv0 - float2(0.5)) / float2(buffer.scalePercent)) + float2(0.5))), float4(buffer.mixturePercent));
        }
        else
        {
            if (buffer.inputType == 4)
            {
                if (buffer.shanheiValue > 0.5)
                {
                    out.gl_FragColor = float4(0.0, 0.0, 0.0, 1.0);
                }
                else
                {
                    out.gl_FragColor = _244;
                }
            }
            else
            {
                out.gl_FragColor = _244;
            }
        }
    }
    out.gl_FragColor.w = _249.w;
    return out;
}

