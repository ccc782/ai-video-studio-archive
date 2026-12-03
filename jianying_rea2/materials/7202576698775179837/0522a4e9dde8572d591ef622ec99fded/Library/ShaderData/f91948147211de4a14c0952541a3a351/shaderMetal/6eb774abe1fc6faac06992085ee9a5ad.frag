#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

struct main0_out
{
    float4 gl_FragColor [[color(0)]];
};

struct main0_in
{
    float2 uv0 [[user(uv0)]];
    float2 v_local_uv [[user(v_local_uv)]];
    float2 v_screen_uv [[user(v_screen_uv)]];
    float2 m [[user(m)]];
    float2 n [[user(n)]];
};

fragment main0_out main0(main0_in in [[stage_in]], texture2d<float> _MainTex [[texture(0)]], texture2d<float> inputTexture [[texture(1)]], sampler _MainTexSmplr [[sampler(0)]], sampler inputTextureSmplr [[sampler(1)]])
{
    main0_out out = {};
    float2 _315 = (in.m + in.n) / (in.v_screen_uv * 2.0);
    float2 _323 = (in.m - in.n) / ((float2(1.0) - in.v_screen_uv) * 2.0);
    float _325 = _315.x;
    float _327 = _323.x;
    float _330 = _315.y;
    float _332 = _323.y;
    float2 _369 = (float2(fma(-(_325 + _327), 0.5, in.v_local_uv.x) / ((_325 - _327) * 0.5), fma(_330 + _332, 0.5, in.v_local_uv.y) / ((_330 - _332) * 0.5)) * 0.5) + float2(0.5);
    float2 _514 = _369;
    _514.y = 1.0 - _369.y;
    float4 _247 = _MainTex.sample(_MainTexSmplr, _514);
    float3 _251 = _247.xyz * 0.699999988079071044921875;
    float _386 = _251.z;
    float _387 = _251.y;
    float4 _406 = mix(float4(_386, _387, -1.0, 0.666666686534881591796875), float4(_387, _386, 0.0, -0.3333333432674407958984375), float4(step(_386, _387)));
    float _410 = _251.x;
    float _411 = _406.x;
    float4 _429 = mix(float4(_411, _406.yw, _410), float4(_410, _406.yz, _411), float4(step(_411, _410)));
    float _431 = _429.x;
    float _433 = _429.w;
    float _435 = _429.y;
    float _437 = _431 - fast::min(_433, _435);
    float4 _530 = _247;
    _530.x = abs(_429.z + ((_433 - _435) / fma(6.0, _437, 1.0000000133514319600180897396058e-10)));
    float3 _491 = mix(float3(1.0), fast::clamp(abs((fract(_530.xxx + float3(1.0, 0.666666686534881591796875, 0.3333333432674407958984375)) * 6.0) - float3(3.0)) - float3(1.0), float3(0.0), float3(1.0)), float3((_437 / (_431 + 1.0000000133514319600180897396058e-10)) * 0.75)) * (_431 * 1.39999997615814208984375);
    float4 _544 = _530;
    _544.x = _491.x;
    float4 _546 = _544;
    _546.y = _491.y;
    float4 _548 = _546;
    _548.z = _491.z;
    out.gl_FragColor = _548 + (inputTexture.sample(inputTextureSmplr, in.uv0) * (1.0 - _247.w));
    return out;
}

