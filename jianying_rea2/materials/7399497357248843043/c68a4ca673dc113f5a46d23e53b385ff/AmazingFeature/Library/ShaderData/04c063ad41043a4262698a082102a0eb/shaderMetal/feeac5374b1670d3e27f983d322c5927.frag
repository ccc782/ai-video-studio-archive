#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

struct main0_out
{
    float4 FragColor [[color(0)]];
};

struct main0_in
{
    float2 uv0 [[user(uv0)]];
};

fragment main0_out main0(main0_in in [[stage_in]], texture2d<float> u_inputTexture [[texture(0)]], sampler u_inputTextureSmplr [[sampler(0)]])
{
    main0_out out = {};
    float4 _80 = u_inputTexture.sample(u_inputTextureSmplr, in.uv0);
    float _102 = _80.x;
    float _105 = _80.y;
    float _109 = _80.z;
    float3 _136 = float3(fma(_109, 0.072200000286102294921875, fma(_102, 0.2125999927520751953125, _105 * 0.715200006961822509765625)), fma(_109, 0.5, fma(_102, -0.114600002765655517578125, _105 * (-0.385399997234344482421875))), fma(_109, -0.0458000004291534423828125, fma(_102, 0.5, _105 * (-0.4541999995708465576171875)))) + float3(0.0, 0.5, 0.5);
    float4 _148 = _80;
    _148.x = _136.x;
    float4 _150 = _148;
    _150.y = _136.y;
    float4 _152 = _150;
    _152.z = _136.z;
    out.FragColor = fast::clamp(_152, float4(0.0), float4(1.0));
    return out;
}

