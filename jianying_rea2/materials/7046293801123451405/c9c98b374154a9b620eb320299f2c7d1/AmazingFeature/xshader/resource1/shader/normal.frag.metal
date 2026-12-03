#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

struct buffer_t
{
    float process;
    float _LinesWidth;
    float _Alpha;
    float firstClip;
    float secondClip;
};

constant float _850 = {};
constant float3 _852 = {};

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
    float2 _784 = float2(in.fTexCoord.x, _850);
    _784.y = in.fTexCoord.y;
    float4 _832;
    if (buffer.process < buffer.firstClip)
    {
        float _371 = 22.0 * fract(sin(dot(fma(floor(_784.yy * float2(8.0)), float2(0.125), float2(floor(buffer.process * 2.5) * 40.0)), float2(1.989799976348876953125, 7.2329998016357421875))) * 43758.546875);
        float2 _379 = _784.yy + float2(6.0 * (floor(buffer.process * _371) / _371));
        float2 _384 = float2(8.0 * buffer._LinesWidth);
        float _400 = (fract(sin(dot(floor(_379 * _384) / _384, float2(1.989799976348876953125, 7.2329998016357421875))) * 43758.546875) + fract(sin(dot(floor(_379 * float2(7.0)) * float2(0.14285714924335479736328125), float2(1.989799976348876953125, 7.2329998016357421875))) * 43758.546875)) - 1.0;
        float _410 = mix(0.0, sign(_400) * fast::clamp((abs(_400) - 0.4000000059604644775390625) * 2.5, 0.0, 1.0), 0.64999997615814208984375);
        float3 _424 = main1Tex.sample(main1TexSmplr, flipY(abs(fast::clamp(_784 + float2(0.100000001490116119384765625 * _410, 0.0), float2(0.0), float2(1.0))))).xyz;
        float _525 = dot(_424, float3(0.2989999949932098388671875, 0.58700001239776611328125, 0.114000000059604644775390625));
        float _437 = dot(_424, float3(-0.14712999761104583740234375, -0.2888599932193756103515625, 0.43599998950958251953125)) / fma(abs(_410) * (-3.0), fast::clamp(0.5 - _410, 0.0, 1.0), 2.0);
        float3 _793 = _852;
        _793.y = _437;
        float _447 = fma(3.25 * _410, fast::clamp(_410 - 0.5, 0.0, 1.0), dot(_424, float3(0.6150000095367431640625, -0.51498997211456298828125, -0.100010000169277191162109375)));
        float3 _796 = _793;
        _796.z = _447;
        _832 = float4(mix(main1Tex.sample(main1TexSmplr, flipY(_784)).xyz, float3(fma(_447, 1.13982999324798583984375, _525), _525 + dot(float2(-0.3946500122547149658203125, -0.5806000232696533203125), _796.yz), fma(_437, 2.0321099758148193359375, _525)), float3(buffer._Alpha)), 1.0);
    }
    else
    {
        float4 _833;
        if ((buffer.process >= buffer.firstClip) && (buffer.process < buffer.secondClip))
        {
            _833 = blendTexture.sample(blendTextureSmplr, _784);
        }
        else
        {
            float _594 = 22.0 * fract(sin(dot(fma(floor(_784.yy * float2(8.0)), float2(0.125), float2(floor(buffer.process * 2.5) * 40.0)), float2(1.989799976348876953125, 7.2329998016357421875))) * 43758.546875);
            float2 _602 = _784.yy + float2(6.0 * (floor(buffer.process * _594) / _594));
            float2 _607 = float2(8.0 * buffer._LinesWidth);
            float _623 = (fract(sin(dot(floor(_602 * _607) / _607, float2(1.989799976348876953125, 7.2329998016357421875))) * 43758.546875) + fract(sin(dot(floor(_602 * float2(7.0)) * float2(0.14285714924335479736328125), float2(1.989799976348876953125, 7.2329998016357421875))) * 43758.546875)) - 1.0;
            float _633 = mix(0.0, sign(_623) * fast::clamp((abs(_623) - 0.4000000059604644775390625) * 2.5, 0.0, 1.0), 0.64999997615814208984375);
            float3 _647 = main2Tex.sample(main2TexSmplr, flipY(abs(fast::clamp(_784 + float2(0.100000001490116119384765625 * _633, 0.0), float2(0.0), float2(1.0))))).xyz;
            float _748 = dot(_647, float3(0.2989999949932098388671875, 0.58700001239776611328125, 0.114000000059604644775390625));
            float _660 = dot(_647, float3(-0.14712999761104583740234375, -0.2888599932193756103515625, 0.43599998950958251953125)) / fma(abs(_633) * (-3.0), fast::clamp(0.5 - _633, 0.0, 1.0), 2.0);
            float3 _816 = _852;
            _816.y = _660;
            float _670 = fma(3.25 * _633, fast::clamp(_633 - 0.5, 0.0, 1.0), dot(_647, float3(0.6150000095367431640625, -0.51498997211456298828125, -0.100010000169277191162109375)));
            float3 _819 = _816;
            _819.z = _670;
            _833 = float4(mix(main2Tex.sample(main2TexSmplr, flipY(_784)).xyz, float3(fma(_670, 1.13982999324798583984375, _748), _748 + dot(float2(-0.3946500122547149658203125, -0.5806000232696533203125), _819.yz), fma(_660, 2.0321099758148193359375, _748)), float3(buffer._Alpha)), 1.0);
        }
        _832 = _833;
    }
    out.gl_FragColor = _832;
    return out;
}

