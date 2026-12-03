#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

struct buffer_t
{
    float4 u_ScreenParams;
    float ints;
};

struct main0_out
{
    float4 o_fragColor [[color(0)]];
};

struct main0_in
{
    float2 v_uv [[user(locn0)]];
};

fragment main0_out main0(main0_in in [[stage_in]], constant buffer_t& buffer, texture2d<float> u_inputTexture [[texture(0)]], sampler u_inputTextureSmplr [[sampler(0)]])
{
    main0_out out = {};
    float4 _t0 = u_inputTexture.sample(u_inputTextureSmplr, in.v_uv);
    float _t1 = 0.0;
    float _t2 = 0.0;
    float _36 = buffer.u_ScreenParams.y / buffer.u_ScreenParams.x;
    if (_36 > 1.55555999279022216796875)
    {
        _t2 = 0.140625;
    }
    else
    {
        if (_36 > 1.1111099720001220703125)
        {
            _t2 = 0.14374999701976776123046875;
        }
        else
        {
            if (_36 > 0.8888900279998779296875)
            {
                _t2 = 0.138888895511627197265625;
            }
            else
            {
                if (_36 > 0.625)
                {
                    _t2 = 0.138888895511627197265625;
                }
                else
                {
                    _t2 = 0.138888895511627197265625;
                }
            }
        }
    }
    float _67 = _t2;
    float _68 = _67 * buffer.ints;
    _t2 = _68;
    bool _73 = in.v_uv.y <= _68;
    bool _83;
    if (!_73)
    {
        _83 = in.v_uv.y >= (1.0 - _t2);
    }
    else
    {
        _83 = _73;
    }
    if (_83)
    {
        _t1 = 0.0;
    }
    else
    {
        _t1 = 1.0;
    }
    float4 _89 = _t0;
    float3 _91 = _89.xyz * _t1;
    _t0.x = _91.x;
    _t0.y = _91.y;
    _t0.z = _91.z;
    out.o_fragColor = _t0;
    return out;
}

