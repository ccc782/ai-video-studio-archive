#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

struct buffer_t
{
    float BRIGHT_SPOT_TRESHOLD;
    float2 iResolution;
    float intensity;
    int CONV_SIDE;
};

struct main0_out
{
    float4 gl_FragColor [[color(0)]];
};

struct main0_in
{
    float2 uv0 [[user(locn0)]];
};

float2 flipv(float2 a) { return float2(a.x, 1.f-a.y); }

fragment main0_out main0(main0_in in [[stage_in]], constant buffer_t& buffer, texture2d<float> inputTexture [[texture(0)]], texture2d<float> inputImageTexture [[texture(1)]], sampler inputTextureSmplr [[sampler(0)]], sampler inputImageTextureSmplr [[sampler(1)]])
{
    main0_out out = {};
    float2 _84 = float2(in.uv0.x, 1.0 - in.uv0.y);
    float2 _90 = _84 * buffer.iResolution;
    float _217;
    float3 _218;
    _218 = float3(0.0);
    _217 = 0.0;
    float3 _223;
    float _225;
    for (int _216 = -8; _216 <= 8; _218 = _223, _217 = _225, _216 += 2)
    {
        _225 = _217;
        _223 = _218;
        float3 _230;
        float _231;
        for (int _219 = -8; _219 <= 8; _225 = _231, _223 = _230, _219 += 2)
        {
            float2 _128 = fma(_84, buffer.iResolution, (float2(float(_216), float(_219)) * buffer.intensity) * 0.5);
            if (distance(_128, _90) <= ((float(buffer.CONV_SIDE) * buffer.intensity) * 0.5))
            {
                float4 _181 = inputTexture.sample(inputTextureSmplr, flipv(_128 / buffer.iResolution));
                float3 _188 = _181.xyz / float3(fast::max(9.9999997473787516355514526367188e-05, _181.w));
                float3 _221;
                if (((_188.x + _188.y) + _188.z) > (buffer.BRIGHT_SPOT_TRESHOLD * 3.0))
                {
                    _221 = _188 * (1.0 + buffer.BRIGHT_SPOT_TRESHOLD);
                }
                else
                {
                    _221 = _188;
                }
                _231 = _225 + 1.0;
                _230 = _223 + _221;
            }
            else
            {
                _231 = _225;
                _230 = _223;
            }
        }
    }
    out.gl_FragColor = float4(_218 / float3(_217), 1.0) * inputImageTexture.sample(inputImageTextureSmplr, _84).w;
    return out;
}

