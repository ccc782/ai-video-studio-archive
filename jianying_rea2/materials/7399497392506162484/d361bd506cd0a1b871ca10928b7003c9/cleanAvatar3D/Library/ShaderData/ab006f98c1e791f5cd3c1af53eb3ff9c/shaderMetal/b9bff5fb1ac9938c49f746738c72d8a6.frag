#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

struct buffer_t
{
    float4 _Atlas_InnerTex_ST;
    float hue;
};

struct main0_out
{
    float4 gl_FragColor [[color(0)]];
};

struct main0_in
{
    float2 uv0 [[user(uv0)]];
};

fragment main0_out main0(main0_in in [[stage_in]], constant buffer_t& buffer, texture2d<float> _MainTex [[texture(0)]], sampler _MainTexSmplr [[sampler(0)]])
{
    main0_out out = {};
    bool _173 = in.uv0.x < buffer._Atlas_InnerTex_ST.z;
    bool _185;
    if (!_173)
    {
        _185 = in.uv0.x > (buffer._Atlas_InnerTex_ST.z + buffer._Atlas_InnerTex_ST.x);
    }
    else
    {
        _185 = _173;
    }
    float4 _273;
    if (_185)
    {
        _273 = float4(0.0);
    }
    else
    {
        bool _192 = in.uv0.y < buffer._Atlas_InnerTex_ST.w;
        bool _204;
        if (!_192)
        {
            _204 = in.uv0.y > (buffer._Atlas_InnerTex_ST.w + buffer._Atlas_InnerTex_ST.y);
        }
        else
        {
            _204 = _192;
        }
        float4 _274;
        if (_204)
        {
            _274 = float4(0.0);
        }
        else
        {
            _274 = _MainTex.sample(_MainTexSmplr, in.uv0);
        }
        _273 = _274;
    }
    out.gl_FragColor = _273;
    float4 _152 = out.gl_FragColor;
    float _219 = buffer.hue * 6.283185482025146484375;
    float _221 = cos(_219);
    float _223 = sin(_219);
    float3 _240 = float3(_221, _223 * (-0.57735002040863037109375), _223 * 0.57735002040863037109375) + float3((1.0 - _221) * 0.3333300054073333740234375);
    float3 _260 = float3x3(_240, float3(_240.zxy), float3(_240.yzx)) * _152.xyz;
    out.gl_FragColor.x = _260.x;
    out.gl_FragColor.y = _260.y;
    out.gl_FragColor.z = _260.z;
    return out;
}

