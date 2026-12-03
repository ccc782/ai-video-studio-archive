#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

struct buffer_t
{
    float process;
    int inputWidth;
    float line_intensity;
    float block_size;
    float block_intensity;
    float firstClip;
    float secondClip;
    int inputHeight;
};

constant float _822 = {};

struct main0_out
{
    float4 gl_FragColor [[color(0)]];
};

struct main0_in
{
    float2 fTexCoord [[user(locn0)]];
};

inline float2 flipY(float2 p) { return float2(p.x, 1.f-p.y); }

fragment main0_out main0(main0_in in [[stage_in]], constant buffer_t& buffer, texture2d<float> main1Tex [[texture(0)]], texture2d<float> blendTexture [[texture(1)]], texture2d<float> main2Tex [[texture(2)]], sampler main1TexSmplr [[sampler(0)]], sampler blendTextureSmplr [[sampler(1)]], sampler main2TexSmplr [[sampler(2)]])
{
    main0_out out = {};
    float2 _774 = float2(in.fTexCoord.x, _822);
    _774.y = in.fTexCoord.y;
    float _314 = fma(fract(sin(dot(float2(in.fTexCoord.y, buffer.process), float2(12.98980045318603515625, 78.233001708984375))) * 43758.546875), 2.0, -1.0);
    float _317 = sin(12.5663700103759765625 * buffer.process);
    float _322 = float(buffer.inputWidth);
    float _325 = (1.0 / _322) * buffer.line_intensity;
    float2 _333 = fract(_774 + float2(_314 * (step(_317, abs(_314)) * _325), 0.0));
    float4 _809;
    if (buffer.process < buffer.firstClip)
    {
        float _416 = floor(buffer.process * 18.5);
        float _373 = fma(-pow(fract(sin(dot(float2(7.234099864959716796875, 1.0) * _416, float2(17.1299991607666015625, 3.71000003814697265625))) * 43758.546875), 3.0), 2.0, pow(fract(sin(dot(floor(_333 * float2(buffer.block_size)) * _416, float2(17.1299991607666015625, 3.71000003814697265625))) * 43758.546875), 2.0));
        float2 _396 = float2(_373 * (0.0500000007450580596923828125 * fract(sin(dot(float2(13.0, 1.0) * _416, float2(17.1299991607666015625, 3.71000003814697265625))) * 43758.546875)), _373 * (0.0500000007450580596923828125 * fract(sin(dot(float2(7.0, 1.0) * _416, float2(17.1299991607666015625, 3.71000003814697265625))) * 43758.546875))) * buffer.block_intensity;
        float4 _778 = main1Tex.sample(main1TexSmplr, flipY(_333));
        _778.y = main1Tex.sample(main1TexSmplr, flipY(_333 + _396)).y;
        float4 _780 = _778;
        _780.z = main1Tex.sample(main1TexSmplr, flipY(_333 - _396)).z;
        _809 = _780;
    }
    else
    {
        float4 _810;
        if ((buffer.process >= buffer.firstClip) && (buffer.process < buffer.secondClip))
        {
            float _239 = float(buffer.inputHeight);
            float2 _248 = _774 - float2(0.5);
            float2 _808;
            if (_322 < _239)
            {
                float2 _789 = _248;
                _789.x = _248.x * ((_322 / _239) * 1.60000002384185791015625);
                _808 = _789;
            }
            else
            {
                float2 _796 = _248;
                _796.y = _248.y * ((_239 / _322) * 1.60000002384185791015625);
                _808 = _796;
            }
            float2 _289 = _808 + float2(0.5);
            float _483 = fma(fract(sin(dot(float2(_289.y, buffer.process), float2(12.98980045318603515625, 78.233001708984375))) * 43758.546875), 2.0, -1.0);
            float2 _502 = fract(_289 + float2(_483 * (step(_317, abs(_483)) * _325), 0.0));
            float _585 = floor(buffer.process * 18.5);
            float _542 = fma(-pow(fract(sin(dot(float2(7.234099864959716796875, 1.0) * _585, float2(17.1299991607666015625, 3.71000003814697265625))) * 43758.546875), 3.0), 2.0, pow(fract(sin(dot(floor(_502 * float2(buffer.block_size)) * _585, float2(17.1299991607666015625, 3.71000003814697265625))) * 43758.546875), 2.0));
            float2 _565 = float2(_542 * (0.0500000007450580596923828125 * fract(sin(dot(float2(13.0, 1.0) * _585, float2(17.1299991607666015625, 3.71000003814697265625))) * 43758.546875)), _542 * (0.0500000007450580596923828125 * fract(sin(dot(float2(7.0, 1.0) * _585, float2(17.1299991607666015625, 3.71000003814697265625))) * 43758.546875))) * buffer.block_intensity;
            float4 _800 = blendTexture.sample(blendTextureSmplr, _502);
            _800.y = blendTexture.sample(blendTextureSmplr, (_502 + _565)).y;
            float4 _802 = _800;
            _802.z = blendTexture.sample(blendTextureSmplr, (_502 - _565)).z;
            _810 = _802;
        }
        else
        {
            float _715 = floor(buffer.process * 18.5);
            float _672 = fma(-pow(fract(sin(dot(float2(7.234099864959716796875, 1.0) * _715, float2(17.1299991607666015625, 3.71000003814697265625))) * 43758.546875), 3.0), 2.0, pow(fract(sin(dot(floor(_333 * float2(buffer.block_size)) * _715, float2(17.1299991607666015625, 3.71000003814697265625))) * 43758.546875), 2.0));
            float2 _695 = float2(_672 * (0.0500000007450580596923828125 * fract(sin(dot(float2(13.0, 1.0) * _715, float2(17.1299991607666015625, 3.71000003814697265625))) * 43758.546875)), _672 * (0.0500000007450580596923828125 * fract(sin(dot(float2(7.0, 1.0) * _715, float2(17.1299991607666015625, 3.71000003814697265625))) * 43758.546875))) * buffer.block_intensity;
            float4 _805 = main2Tex.sample(main2TexSmplr, flipY(_333));
            _805.y = main2Tex.sample(main2TexSmplr, flipY(_333 + _695)).y;
            float4 _807 = _805;
            _807.z = main2Tex.sample(main2TexSmplr, flipY(_333 - _695)).z;
            _810 = _807;
        }
        _809 = _810;
    }
    out.gl_FragColor = _809;
    return out;
}

