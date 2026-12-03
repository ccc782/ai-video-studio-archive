#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

struct buffer_t
{
    float _alpha;
    float4 _Atlas_InnerTex_ST;
};

struct main0_out
{
    float4 gl_FragColor [[color(0)]];
};

struct main0_in
{
    float2 uv0 [[user(uv0)]];
    float4 ucolor [[user(ucolor)]];
};

fragment main0_out main0(main0_in in [[stage_in]], constant buffer_t& buffer, texture2d<float> _MainTex [[texture(0)]], sampler _MainTexSmplr [[sampler(0)]])
{
    main0_out out = {};
    bool _105 = in.uv0.x < buffer._Atlas_InnerTex_ST.z;
    bool _117;
    if (!_105)
    {
        _117 = in.uv0.x > (buffer._Atlas_InnerTex_ST.z + buffer._Atlas_InnerTex_ST.x);
    }
    else
    {
        _117 = _105;
    }
    float4 _160;
    if (_117)
    {
        _160 = float4(0.0);
    }
    else
    {
        bool _124 = in.uv0.y < buffer._Atlas_InnerTex_ST.w;
        bool _136;
        if (!_124)
        {
            _136 = in.uv0.y > (buffer._Atlas_InnerTex_ST.w + buffer._Atlas_InnerTex_ST.y);
        }
        else
        {
            _136 = _124;
        }
        float4 _161;
        if (_136)
        {
            _161 = float4(0.0);
        }
        else
        {
            _161 = (_MainTex.sample(_MainTexSmplr, in.uv0) * in.ucolor) * fast::min(buffer._alpha, 1.0);
        }
        _160 = _161;
    }
    out.gl_FragColor = _160;
    return out;
}

