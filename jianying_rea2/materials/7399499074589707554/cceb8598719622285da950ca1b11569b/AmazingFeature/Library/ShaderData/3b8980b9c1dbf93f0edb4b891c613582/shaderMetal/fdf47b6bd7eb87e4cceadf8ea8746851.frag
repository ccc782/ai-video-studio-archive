#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

struct buffer_t
{
    float u_Index;
    float u_EyeLightStrength;
    float u_SrcStrength;
    float u_Alpha;
};

struct main0_out
{
    float4 gl_FragColor [[color(0)]];
};

struct main0_in
{
    float2 uv0 [[user(uv0)]];
};

fragment main0_out main0(main0_in in [[stage_in]], constant buffer_t& buffer, texture2d<float> inputTex [[texture(0)]], texture2d<float> srcTex [[texture(1)]], texture2d<float> eyeLineTex [[texture(2)]], texture2d<float> srcEyeLineTex [[texture(3)]], texture2d<float> colTex [[texture(4)]], sampler inputTexSmplr [[sampler(0)]], sampler srcTexSmplr [[sampler(1)]], sampler eyeLineTexSmplr [[sampler(2)]], sampler srcEyeLineTexSmplr [[sampler(3)]], sampler colTexSmplr [[sampler(4)]])
{
    main0_out out = {};
    float4 _194 = (float4(1.0) - exp(-eyeLineTex.sample(eyeLineTexSmplr, in.uv0))) * colTex.sample(colTexSmplr, float2(buffer.u_Index, 0.5));
    float _264 = _194.z;
    float _265 = _194.y;
    float4 _284 = mix(float4(_264, _265, -1.0, 0.666666686534881591796875), float4(_265, _264, 0.0, -0.3333333432674407958984375), float4(step(_264, _265)));
    float _288 = _194.x;
    float _289 = _284.x;
    float4 _307 = mix(float4(_289, _284.yw, _288), float4(_288, _284.yz, _289), float4(step(_289, _288)));
    float _309 = _307.x;
    float _311 = _307.w;
    float _313 = _307.y;
    float _315 = _309 - fast::min(_311, _313);
    float4 _385 = _194;
    _385.x = abs(_307.z + ((_311 - _313) / fma(6.0, _315, 1.0000000133514319600180897396058e-10)));
    float3 _369 = mix(float3(1.0), fast::clamp(abs((fract(_385.xxx + float3(1.0, 0.666666686534881591796875, 0.3333333432674407958984375)) * 6.0) - float3(3.0)) - float3(1.0), float3(0.0), float3(1.0)), float3((_315 / (_309 + 1.0000000133514319600180897396058e-10)) * 1.5)) * _309;
    float4 _396 = _385;
    _396.x = _369.x;
    float4 _398 = _396;
    _398.y = _369.y;
    float4 _400 = _398;
    _400.z = _369.z;
    float4 _228 = (_400 * buffer.u_EyeLightStrength) + (srcEyeLineTex.sample(srcEyeLineTexSmplr, in.uv0) * buffer.u_SrcStrength);
    float4 _238 = ((srcTex.sample(srcTexSmplr, in.uv0) * (1.0 - _228.w)) * buffer.u_Alpha) + _228;
    out.gl_FragColor = _238 + (inputTex.sample(inputTexSmplr, in.uv0) * (1.0 - _238.w));
    return out;
}

