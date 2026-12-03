#pragma clang diagnostic ignored "-Wmissing-prototypes"

#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

// Implementation of the GLSL mod() function, which is slightly different than Metal fmod()
template<typename Tx, typename Ty>
inline Tx mod(Tx x, Ty y)
{
    return x - y * floor(x / y);
}

struct buffer_t
{
    float2 u_ScreenParams;
    float trans_scale;
    float max_angle;
    float angle_intensity;
    float light_intensity;
};

struct main0_out
{
    float4 gl_FragColor [[color(0)]];
};

struct main0_in
{
    float2 fTexCoord [[user(fTexCoord)]];
};

fragment main0_out main0(main0_in in [[stage_in]], constant buffer_t& buffer, texture2d<float> u_FBOTexture [[texture(0)]], sampler u_FBOTextureSmplr [[sampler(0)]])
{
    main0_out out = {};
    float2 _246 = (in.fTexCoord - float2(0.5)) * buffer.trans_scale;
    float4 _548;
    _548 = float4(0.0);
    for (int _547 = 0; _547 < 50; )
    {
        float _337 = (mix(0.0, buffer.max_angle, float(_547) * 0.0199999995529651641845703125) * buffer.angle_intensity) * 0.01745329238474369049072265625;
        float _351 = buffer.u_ScreenParams.y / buffer.u_ScreenParams.x;
        float2 _512 = _246;
        _512.y = _246.y * _351;
        float _357 = cos(_337);
        float _359 = sin(_337);
        float2 _369 = _512 * float2x2(float2(_357, -_359), float2(_359, _357));
        float2 _515 = _369;
        _515.y = _369.y / _351;
        _548 += u_FBOTexture.sample(u_FBOTextureSmplr, abs(mod(_515 + float2(-0.5), float2(2.0)) - float2(1.0)));
        _547++;
        continue;
    }
    float4 _296 = _548 * float4(0.0199999995529651641845703125);
    float _404 = _296.z;
    float _405 = _296.y;
    float4 _424 = mix(float4(_404, _405, -1.0, 0.666666686534881591796875), float4(_405, _404, 0.0, -0.3333333432674407958984375), float4(step(_404, _405)));
    float _428 = _296.x;
    float _429 = _424.x;
    float4 _447 = mix(float4(_429, _424.yw, _428), float4(_428, _424.yz, _429), float4(step(_429, _428)));
    float _449 = _447.x;
    float _451 = _447.w;
    float _453 = _447.y;
    float _455 = _449 - fast::min(_451, _453);
    float _475 = _455 / (_449 + 1.0000000133514319600180897396058e-10);
    float3 _509 = mix(float3(1.0), fast::clamp(abs((fract(float3(abs(_447.z + ((_451 - _453) / fma(6.0, _455, 1.0000000133514319600180897396058e-10))), _475, _449).xxx + float3(1.0, 0.666666686534881591796875, 0.3333333432674407958984375)) * 6.0) - float3(3.0)) - float3(1.0), float3(0.0), float3(1.0)), float3(_475 * buffer.light_intensity)) * _449;
    float4 _536 = _296;
    _536.x = _509.x;
    float4 _538 = _536;
    _538.y = _509.y;
    float4 _540 = _538;
    _540.z = _509.z;
    float3 _320 = _540.xyz * buffer.light_intensity;
    float4 _542 = _540;
    _542.x = _320.x;
    float4 _544 = _542;
    _544.y = _320.y;
    float4 _546 = _544;
    _546.z = _320.z;
    out.gl_FragColor = _546;
    return out;
}

