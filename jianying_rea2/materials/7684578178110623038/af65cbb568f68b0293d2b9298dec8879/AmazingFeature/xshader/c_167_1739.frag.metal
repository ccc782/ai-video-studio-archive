#pragma clang diagnostic ignored "-Wmissing-prototypes"

#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

struct buffer_t
{
    float u_ratio;
    float u_noiseScale;
    float u_transitionProgress;
    float u_edgeFeather;
};

struct main0_out
{
    float4 gl_FragColor [[color(0)]];
};

struct main0_in
{
    float2 vUv [[user(vUv)]];
};

static inline __attribute__((always_inline))
float2 getAspectCorrectUV(thread const float2& uv, constant float& u_ratio)
{
    float2 aspectUV = uv;
    if (u_ratio > 1.0)
    {
        aspectUV.y /= u_ratio;
        aspectUV.y += ((1.0 - (1.0 / u_ratio)) * 0.5);
    }
    else
    {
        aspectUV.x *= u_ratio;
        aspectUV.x += ((1.0 - u_ratio) * 0.5);
    }
    return aspectUV;
}

static inline __attribute__((always_inline))
float snoise(thread const float2& p)
{
    return fract(sin(dot(p, float2(12.98980045318603515625, 78.233001708984375))) * 43758.546875);
}

fragment main0_out main0(main0_in in [[stage_in]], constant buffer_t& buffer, texture2d<float> texture1 [[texture(0)]], texture2d<float> texture2 [[texture(1)]], sampler texture1Smplr [[sampler(0)]], sampler texture2Smplr [[sampler(1)]])
{
    main0_out out = {};
    float2 param = in.vUv;
    float2 aspectUv = getAspectCorrectUV(param, buffer.u_ratio);
    float2 center = float2(0.5);
    float distFromCenter = length(aspectUv - center);
    float2 param_1 = in.vUv * buffer.u_noiseScale;
    float _noise = snoise(param_1);
    float noiseOffset = (_noise - 0.5) * 0.1500000059604644775390625;
    float maxRadius = 0.707099974155426025390625;
    float currentRadius = (buffer.u_transitionProgress * maxRadius) + noiseOffset;
    float inkMask = 1.0 - smoothstep(currentRadius - buffer.u_edgeFeather, currentRadius + buffer.u_edgeFeather, distFromCenter);
    float4 texA = texture1.sample(texture1Smplr, in.vUv);
    float4 texB = texture2.sample(texture2Smplr, in.vUv);
    out.gl_FragColor = mix(texA, texB, float4(inkMask));
    return out;
}

