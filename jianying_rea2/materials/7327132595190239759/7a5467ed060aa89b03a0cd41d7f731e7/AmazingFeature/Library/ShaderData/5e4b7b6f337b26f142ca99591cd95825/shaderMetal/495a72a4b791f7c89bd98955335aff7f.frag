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
    float u_colorPhase;
    float u_colorLoops;
    float u_midpoint;
    int u_glowColors;
    float3 u_colorA;
    float3 u_colorB;
    int u_show;
    float u_intensity;
    int u_blendMode;
};

struct main0_out
{
    float4 gl_FragColor [[color(0)]];
};

struct main0_in
{
    float2 uv0 [[user(uv0)]];
};

fragment main0_out main0(main0_in in [[stage_in]], constant buffer_t& buffer, texture2d<float> u_inputTexture [[texture(0)]], texture2d<float> u_blurTexture [[texture(1)]], sampler u_inputTextureSmplr [[sampler(0)]], sampler u_blurTextureSmplr [[sampler(1)]])
{
    main0_out out = {};
    do
    {
        float4 _243 = u_inputTexture.sample(u_inputTextureSmplr, in.uv0);
        float4 _248 = u_blurTexture.sample(u_blurTextureSmplr, in.uv0);
        if (buffer.u_show == 1)
        {
            out.gl_FragColor = _248;
            break;
        }
        float4 _668;
        do
        {
            if (buffer.u_glowColors < 1)
            {
                _668 = _248;
                break;
            }
            if (buffer.u_glowColors == 1)
            {
                float _666;
                do
                {
                    float _496 = mod(_248.x + buffer.u_colorPhase, 1.0099999904632568359375);
                    float _503 = fma(-_496, buffer.u_colorLoops, ceil(_496 * buffer.u_colorLoops));
                    if (buffer.u_midpoint == 0.5)
                    {
                        _666 = _503;
                        break;
                    }
                    float _510 = fast::clamp(buffer.u_midpoint, 0.00999999977648258209228515625, 0.9900000095367431640625);
                    float _523 = _503 / fast::max(2.0 * _510, 9.9999997473787516355514526367188e-05);
                    if (_523 < 0.5)
                    {
                        _666 = fast::clamp(_523, 0.0, 0.5);
                        break;
                    }
                    _666 = fast::clamp(((_503 - 1.0) / (2.0 * fast::max(1.0 - _510, 9.9999997473787516355514526367188e-05))) + 1.0, 0.5, 1.0);
                    break;
                } while(false);
                float3 _449 = mix(buffer.u_colorA, buffer.u_colorB, float3(_666)) * _248.w;
                float4 _604 = _248;
                _604.x = _449.x;
                float4 _606 = _604;
                _606.y = _449.y;
                float4 _608 = _606;
                _608.z = _449.z;
                _668 = _608;
                break;
            }
            else
            {
                if (buffer.u_glowColors == 2)
                {
                    float _556 = fma(mod(mod(_248.x + buffer.u_colorPhase, 1.0), 1.0 / buffer.u_colorLoops) * buffer.u_colorLoops, 2.0, -1.0);
                    float _600 = fma(buffer.u_midpoint, 0.7999999523162841796875, 0.100000001490116119384765625);
                    float _664;
                    if (_600 <= 0.5)
                    {
                        _664 = 0.5 * (1.0 + cos(3.141592502593994140625 * pow(abs(_556), 2.0 * _600)));
                    }
                    else
                    {
                        _664 = fma(-0.5, 1.0 + cos(3.141592502593994140625 * pow(1.0 - abs(_556), 2.0 * (1.0 - _600))), 1.0);
                    }
                    float3 _471 = mix(buffer.u_colorB, buffer.u_colorA, float3(_664)) * _248.w;
                    float4 _612 = _248;
                    _612.x = _471.x;
                    float4 _614 = _612;
                    _614.y = _471.y;
                    float4 _616 = _614;
                    _616.z = _471.z;
                    _668 = _616;
                    break;
                }
            }
            _668 = _248;
            break;
        } while(false);
        float3 _266 = _668.xyz * buffer.u_intensity;
        float4 _618 = _668;
        _618.x = _266.x;
        float4 _620 = _618;
        _620.y = _266.y;
        float4 _622 = _620;
        _622.z = _266.z;
        if (buffer.u_show == 2)
        {
            out.gl_FragColor = _622;
            break;
        }
        float4 _669;
        float4 _674;
        if (buffer.u_blendMode == 1)
        {
            float4 _290 = (float4(1.0) - _248) + _622;
            float3 _295 = _290.xyz * _243.xyz;
            float4 _624 = _243;
            _624.x = _295.x;
            float4 _626 = _624;
            _626.y = _295.y;
            float4 _628 = _626;
            _628.z = _295.z;
            _674 = _628;
            _669 = _290;
        }
        else
        {
            float4 _675;
            if (buffer.u_blendMode == 2)
            {
                float3 _312 = abs(_622.xyz - _243.xyz);
                float4 _630 = _243;
                _630.x = _312.x;
                float4 _632 = _630;
                _632.y = _312.y;
                float4 _634 = _632;
                _634.z = _312.z;
                _675 = _634;
            }
            else
            {
                float4 _676;
                if (buffer.u_blendMode == 3)
                {
                    float3 _329 = fast::max(_622.xyz, _243.xyz);
                    float4 _636 = _243;
                    _636.x = _329.x;
                    float4 _638 = _636;
                    _638.y = _329.y;
                    float4 _640 = _638;
                    _640.z = _329.z;
                    _676 = _640;
                }
                else
                {
                    float4 _677;
                    if (buffer.u_blendMode == 4)
                    {
                        float3 _345 = _243.xyz;
                        float3 _352 = fma(-_622.xyz, _345, _622.xyz + _345);
                        float4 _642 = _243;
                        _642.x = _352.x;
                        float4 _644 = _642;
                        _644.y = _352.y;
                        float4 _646 = _644;
                        _646.z = _352.z;
                        _677 = _646;
                    }
                    else
                    {
                        float4 _678;
                        if (buffer.u_blendMode == 5)
                        {
                            float3 _366 = _243.xyz;
                            float3 _376 = fma(-(_366 * 2.0), _622.xyz, _366 + _622.xyz);
                            float4 _648 = _243;
                            _648.x = _376.x;
                            float4 _650 = _648;
                            _650.y = _376.y;
                            float4 _652 = _650;
                            _652.z = _376.z;
                            _678 = _652;
                        }
                        else
                        {
                            float3 _388 = _622.xyz + _243.xyz;
                            float4 _654 = _243;
                            _654.x = _388.x;
                            float4 _656 = _654;
                            _656.y = _388.y;
                            float4 _658 = _656;
                            _658.z = _388.z;
                            _678 = _658;
                        }
                        _677 = _678;
                    }
                    _676 = _677;
                }
                _675 = _676;
            }
            _674 = _675;
            _669 = _622;
        }
        float4 _663 = _674;
        _663.w = fma(1.0 - _669.w, _243.w, _669.w);
        out.gl_FragColor = _663;
        break;
    } while(false);
    return out;
}

