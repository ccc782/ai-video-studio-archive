#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

struct buffer_t
{
    float u_Offset;
    float u_Intensity;
    float u_GrayscaleCorrect;
    float use_linear_light;
};

struct main0_out
{
    float4 gl_FragColor [[color(0)]];
};

struct main0_in
{
    float2 uv0 [[user(uv0)]];
};

fragment main0_out main0(main0_in in [[stage_in]], constant buffer_t& buffer, texture2d<float> u_InputTex [[texture(0)]], sampler u_InputTexSmplr [[sampler(0)]])
{
    main0_out out = {};
    float4 _117 = u_InputTex.sample(u_InputTexSmplr, in.uv0);
    bool _156 = buffer.use_linear_light < 0.5;
    float4 _257;
    if (_156)
    {
        float3 _160 = pow(_117.xyz, float3(2.2000000476837158203125));
        float4 _228 = _117;
        _228.x = _160.x;
        float4 _230 = _228;
        _230.y = _160.y;
        float4 _232 = _230;
        _232.z = _160.z;
        _257 = _232;
    }
    else
    {
        _257 = _117;
    }
    float3 _172 = _257.xyz * pow(2.0, buffer.u_Intensity);
    float4 _234 = _257;
    _234.x = _172.x;
    float4 _236 = _234;
    _236.y = _172.y;
    float4 _238 = _236;
    _238.z = _172.z;
    float3 _183 = _238.xyz + float3(buffer.u_Offset);
    float4 _240 = _238;
    _240.x = _183.x;
    float4 _242 = _240;
    _242.y = _183.y;
    float4 _244 = _242;
    _244.z = _183.z;
    float3 _201 = pow(abs(_244.xyz), float3(1.0 / buffer.u_GrayscaleCorrect)) * sign(_244.xyz);
    float4 _246 = _244;
    _246.x = _201.x;
    float4 _248 = _246;
    _248.y = _201.y;
    float4 _250 = _248;
    _250.z = _201.z;
    float4 _258;
    if (_156)
    {
        float3 _219 = pow(abs(_250.xyz), float3(0.4545454680919647216796875)) * sign(_250.xyz);
        float4 _252 = _250;
        _252.x = _219.x;
        float4 _254 = _252;
        _254.y = _219.y;
        float4 _256 = _254;
        _256.z = _219.z;
        _258 = _256;
    }
    else
    {
        _258 = _250;
    }
    out.gl_FragColor = _258;
    float4 _136 = out.gl_FragColor;
    float _142 = out.gl_FragColor.w;
    float3 _145 = fast::clamp(_136.xyz, float3(0.0), float3(_142));
    out.gl_FragColor.x = _145.x;
    out.gl_FragColor.y = _145.y;
    out.gl_FragColor.z = _145.z;
    return out;
}

