#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

struct buffer_t
{
    float BRIGHT_SPOT_TRESHOLD;
    float2 iResolution;
    float intensity;
    int CONV_SIDE;
};

struct main0_out
{
    float4 gl_FragColor [[color(0)]];
};

struct main0_in
{
    float2 uv0 [[user(locn0)]];
};

float2 flipv(float2 a) { return float2(a.x, 1.f-a.y); }

fragment main0_out main0(main0_in in [[stage_in]], constant buffer_t& buffer, texture2d<float> inputTexture [[texture(0)]], texture2d<float> inputImageTexture [[texture(1)]], sampler inputTextureSmplr [[sampler(0)]], sampler inputImageTextureSmplr [[sampler(1)]])
{
    main0_out out_860bfef7e553e6cf0becc809a21d3fb7 = {};
    float  intensity = clamp(buffer.intensity, 0.001f, 0.999f);
    float2 uv        = float2(in.uv0.x, 1.0 - in.uv0.y);
    float2 un        = uv * buffer.iResolution;
    float3 res       = float3(0);
    float  n         = 0.f;
    float2 scale     = float2(1.f) / buffer.iResolution;
    for( int x = -8; x <= 8; x+=2 ) {
        for( int y = -8; y <= 8; y+=2 ) {
            float2 u_ = un + float2(x, y) * intensity * 0.5f;
            if( distance(u_, un) <= float(buffer.CONV_SIDE) * intensity * 0.5f ) {
            	u_ *= scale; // /= buffer.iResolution;
                float4 c = inputTexture.sample(inputTextureSmplr, flipv(u_));
                float3 p = c.rgb / fast::max(0.0001f, c.a);
                if( p.x + p.y + p.z > buffer.BRIGHT_SPOT_TRESHOLD * 3.f ) {
                    p *= (1.f + buffer.BRIGHT_SPOT_TRESHOLD);
                }
                res += p;
                n+=1.f;
            }
        }
    }
    res /= n;
    out_860bfef7e553e6cf0becc809a21d3fb7.gl_FragColor = float4(res, 1.0f) * inputImageTexture.sample(inputImageTextureSmplr, uv).w;
    return out_860bfef7e553e6cf0becc809a21d3fb7;
}

