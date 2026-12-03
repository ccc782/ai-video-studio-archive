#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

struct buffer_t
{
    float u_threshold;
    int u_glowColors;
};

constant float4 _389 = {};

struct main0_out
{
    float4 gl_FragColor [[color(0)]];
};

struct main0_in
{
    float2 uv0 [[user(locn0)]];
};

fragment main0_out main0(main0_in in [[stage_in]], constant buffer_t& buffer, texture2d<float> u_inputTexture [[texture(0)]], sampler u_inputTextureSmplr [[sampler(0)]])
{
    main0_out out = {};
    float4 _196 = u_inputTexture.sample(u_inputTextureSmplr, in.uv0);
    float4 _378;
    do
    {
        if (buffer.u_glowColors == 1)
        {
            _378 = float4(smoothstep(float3(fma(-0.119999997317790985107421875, buffer.u_threshold, buffer.u_threshold)), float3(buffer.u_threshold + 0.070000000298023223876953125), float3(dot(_196.xyz, float3(0.2989999949932098388671875, 0.58700001239776611328125, 0.114000000059604644775390625)))).xyzx);
            break;
        }
        else
        {
            if (buffer.u_glowColors == 2)
            {
                float _297 = fast::clamp(buffer.u_threshold, 0.00999999977648258209228515625, 1.0);
                _378 = float4(smoothstep(float3(fma(-0.119999997317790985107421875, buffer.u_threshold, _297)), float3(_297 + 0.0900000035762786865234375), float3(dot(_196.xyz, float3(0.2989999949932098388671875, 0.58700001239776611328125, 0.114000000059604644775390625)))).xyzx);
                break;
            }
        }
        float _324 = fast::clamp(buffer.u_threshold, 0.00999999977648258209228515625, 1.0);
        float3 _335 = smoothstep(float3(fma(-0.07500000298023223876953125, buffer.u_threshold, _324)), float3(_324 + 0.115000002086162567138671875), _196.xyz);
        float4 _367 = _389;
        _367.x = _335.x;
        float4 _369 = _367;
        _369.y = _335.y;
        float4 _371 = _369;
        _371.z = _335.z;
        float3 _347 = pow(_371.xyz, float3(0.454545438289642333984375));
        float4 _373 = _196;
        _373.x = _347.x;
        float4 _375 = _373;
        _375.y = _347.y;
        float4 _377 = _375;
        _377.z = _347.z;
        _378 = _377;
        break;
    } while(false);
    out.gl_FragColor = _378;
    return out;
}

