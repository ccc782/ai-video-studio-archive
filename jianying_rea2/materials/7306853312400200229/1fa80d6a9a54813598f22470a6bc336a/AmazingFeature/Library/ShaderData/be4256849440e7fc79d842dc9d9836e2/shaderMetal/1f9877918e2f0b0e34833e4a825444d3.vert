#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

struct buffer_t
{
    float u_Twist;
};

struct main0_out
{
    float2 uv0 [[user(uv0)]];
    float4 gl_Position [[position]];
};

struct main0_in
{
    float2 position [[attribute(0)]];
    float2 texcoord0 [[attribute(1)]];
};

vertex main0_out main0(main0_in in [[stage_in]], constant buffer_t& buffer)
{
    main0_out out = {};
    float4 _79 = float4(in.position, 0.0, 1.0);
    float2 _84 = _79.xy;
    float2 _164;
    do
    {
        float _117 = abs(buffer.u_Twist);
        if (_117 <= 9.9999999747524270787835121154785e-07)
        {
            _164 = _84;
            break;
        }
        float2 _126 = (_84 * 0.5) + float2(0.5);
        float _139 = _117 * (sin(_126.x * 3.141592502593994140625) * sin(_126.y * 3.141592502593994140625));
        float _163;
        if (buffer.u_Twist > 0.0)
        {
            _163 = mix(1.0, 1.89999997615814208984375, _139);
        }
        else
        {
            _163 = mix(1.0, 0.25, _139);
        }
        _164 = _84 * _163;
        break;
    } while(false);
    float4 _159 = _79;
    _159.x = _164.x;
    float4 _161 = _159;
    _161.y = _164.y;
    out.gl_Position = _161;
    out.uv0 = in.texcoord0;
    out.gl_Position.z = (out.gl_Position.z + out.gl_Position.w) * 0.5;       // Adjust clip-space for Metal
    return out;
}

