#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

struct main0_out
{
    float4 gl_FragColor [[color(0)]];
};

struct main0_in
{
    float4 v_color [[user(v_color)]];
    float4 v_bloomPara [[user(v_bloomPara)]];
    float4 v_bloomPara2 [[user(v_bloomPara2)]];
    float2 v_local_uv [[user(v_local_uv)]];
    float2 v_screen_uv [[user(v_screen_uv)]];
    float2 m [[user(m)]];
    float2 n [[user(n)]];
};

fragment main0_out main0(main0_in in [[stage_in]], texture2d<float> _MainTex [[texture(0)]], sampler _MainTexSmplr [[sampler(0)]])
{
    main0_out out = {};
    float2 _681 = (in.m + in.n) / (in.v_screen_uv * 2.0);
    float2 _689 = (in.m - in.n) / ((float2(1.0) - in.v_screen_uv) * 2.0);
    float _691 = _681.x;
    float _693 = _689.x;
    float _696 = _681.y;
    float _698 = _689.y;
    float2 _735 = (float2(fma(-(_691 + _693), 0.5, in.v_local_uv.x) / ((_691 - _693) * 0.5), fma(_696 + _698, 0.5, in.v_local_uv.y) / ((_696 - _698) * 0.5)) * 0.5) + float2(0.5);
    float2 _1333 = _735;
    _1333.y = 1.0 - _735.y;
    float _626 = pow(in.v_bloomPara.y, 0.20000000298023223876953125);
    float _630 = pow(in.v_bloomPara.x, 0.20000000298023223876953125);
    float2 _777 = (_1333 - float2(1.0 - in.v_bloomPara.z, 1.0 - in.v_bloomPara.w)) * (_626 * 0.02500000037252902984619140625);
    int _1376;
    float4 _1377;
    float _1380;
    float2 _1382;
    float _1383;
    _1383 = 1.0;
    _1382 = _1333 + (_777 * fract(sin(dot(_1333, float2(12.98980045318603515625, 78.233001708984375))) * 43758.546875));
    _1380 = 0.0;
    _1377 = float4(0.0);
    _1376 = 0;
    for (; _1376 < 64; )
    {
        float2 _795 = _1382 - _777;
        float _803 = _1383 * 0.587670028209686279296875;
        float _815 = fma(_1383, 0.0587670020759105682373046875, _1380);
        _1383 *= 0.89999997615814208984375;
        _1382 = _795;
        _1380 = _815;
        _1377 += ((_MainTex.sample(_MainTexSmplr, _795) * 0.100000001490116119384765625) * _803);
        _1376++;
        continue;
    }
    float4 _825 = _MainTex.sample(_MainTexSmplr, _1333);
    float4 _826 = _825 * 0.699999988079071044921875;
    float _1205 = _826.z;
    float _1206 = _826.y;
    float4 _1225 = mix(float4(_1205, _1206, -1.0, 0.666666686534881591796875), float4(_1206, _1205, 0.0, -0.3333333432674407958984375), float4(step(_1205, _1206)));
    float _1229 = _826.x;
    float _1230 = _1225.x;
    float4 _1248 = mix(float4(_1230, _1225.yw, _1229), float4(_1229, _1225.yz, _1230), float4(step(_1230, _1229)));
    float _1250 = _1248.x;
    float _1252 = _1248.w;
    float _1254 = _1248.y;
    float _1256 = _1250 - fast::min(_1252, _1254);
    float4 _1349 = _826;
    _1349.x = abs(_1248.z + ((_1252 - _1254) / fma(6.0, _1256, 1.0000000133514319600180897396058e-10)));
    float3 _1310 = mix(float3(1.0), fast::clamp(abs((fract(_1349.xxx + float3(1.0, 0.666666686534881591796875, 0.3333333432674407958984375)) * 6.0) - float3(3.0)) - float3(1.0), float3(0.0), float3(1.0)), float3((_1256 / (_1250 + 1.0000000133514319600180897396058e-10)) * 0.75)) * (_1250 * 1.39999997615814208984375);
    float4 _1363 = _1349;
    _1363.x = _1310.x;
    float4 _1365 = _1363;
    _1365.y = _1310.y;
    float4 _1367 = _1365;
    _1367.z = _1310.z;
    float4 _1378;
    if (in.v_bloomPara2.x > 0.5)
    {
        float3 _863 = (in.v_color.xyz * _1377.w) * in.v_color.w;
        float4 _1370 = _1377;
        _1370.x = _863.x;
        float4 _1372 = _1370;
        _1372.y = _863.y;
        float4 _1374 = _1372;
        _1374.z = _863.z;
        _1378 = _1374;
    }
    else
    {
        _1378 = _1377;
    }
    out.gl_FragColor = _1367 + ((((fast::clamp(pow(_1378, float4(1.0 / fma(_630, 1.5, 0.00999999977648258209228515625))) * (_630 * 1.5), float4(0.0), float4(1.0)) / float4(_1380)) * 1.0) * (1.0 - fast::clamp(_826.w, 0.0, 1.0))) * _626);
    return out;
}

