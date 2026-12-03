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
    float scale;
    float light_warpSoftness;
    float light_intensity;
    float light_shape;
    float2 light_coordinate;
    float light_radius;
    float scale_degree;
    float light_enhance;
    float light_colorSource;
    float3 light_color;
    float light_transferMode;
};

constant float _1429 = {};

struct main0_out
{
    float4 gl_FragColor [[color(0)]];
};

struct main0_in
{
    float2 uv0 [[user(uv0)]];
};

fragment main0_out main0(main0_in in [[stage_in]], constant buffer_t& buffer, texture2d<float> inputTexture [[texture(0)]], sampler inputTextureSmplr [[sampler(0)]])
{
    main0_out out = {};
    float4 _626 = inputTexture.sample(inputTextureSmplr, in.uv0);
    float2 _1445;
    if (buffer.light_shape < 0.5)
    {
        float2 _1444;
        do
        {
            float2 _780 = float2(buffer.scale, 1.0);
            float2 _787 = ((in.uv0 - buffer.light_coordinate) * _780) * float2(1.75438594818115234375);
            float _789 = _787.x;
            float _791 = _787.y;
            float _798 = fma(_789, _789, _791 * _791);
            float _801 = _798 * _798;
            float _813 = fma(-0.12800000607967376708984375, _798 * _801, fma(0.268999993801116943359375, _801, fma(0.84899997711181640625, _798, 1.0)));
            if (buffer.light_radius < 220.0)
            {
                float _834 = 220.0 - buffer.light_radius;
                float2 _1443;
                _1443 = ((((_787 / float2(_813)) * 0.569999992847442626953125) * 2.5) * (buffer.light_radius * pow(fma(-buffer.light_warpSoftness, 0.00999999977648258209228515625, 1.0), 5.0))) + buffer.light_coordinate;
                for (int _1442 = 0; _1442 < 16; )
                {
                    float2 _872 = (_1443 - buffer.light_coordinate) * _780;
                    _1443 = ((_872 * pow(pow(length(_872 * 2.0), 1.2000000476837158203125) + 1.0, -pow(_834 * 0.00593749992549419403076171875, 3.0))) / _780) + buffer.light_coordinate;
                    _1442++;
                    continue;
                }
                _1444 = _1443;
                break;
            }
            else
            {
                _1444 = ((((_787 / float2(_813)) * 0.569999992847442626953125) * 2.5) * fma(buffer.light_radius - 220.0, 0.00200000009499490261077880859375, 1.0)) + buffer.light_coordinate;
                break;
            }
        } while(false);
        _1445 = _1444;
    }
    else
    {
        float _927 = mod(buffer.scale_degree, 90.0);
        float _928 = 90.0 - _927;
        float _1412;
        if (_928 == 45.0)
        {
            bool _936 = in.uv0.x <= buffer.light_coordinate.x;
            bool _944;
            if (_936)
            {
                _944 = in.uv0.y >= buffer.light_coordinate.y;
            }
            else
            {
                _944 = _936;
            }
            float _1413;
            if (_944)
            {
                _1413 = 1.0;
            }
            else
            {
                bool _959;
                if (_936)
                {
                    _959 = in.uv0.y <= buffer.light_coordinate.y;
                }
                else
                {
                    _959 = _936;
                }
                float _1414;
                if (_959)
                {
                    _1414 = 2.0;
                }
                else
                {
                    bool _966 = in.uv0.x >= buffer.light_coordinate.x;
                    bool _974;
                    if (_966)
                    {
                        _974 = in.uv0.y <= buffer.light_coordinate.y;
                    }
                    else
                    {
                        _974 = _966;
                    }
                    _1414 = _974 ? 3.0 : 4.0;
                }
                _1413 = _1414;
            }
            _1412 = _1413;
        }
        else
        {
            float _1225;
            float _1228;
            float _985 = tan((135.0 - _927) * 0.01745329238474369049072265625);
            float _992 = (_985 < 0.0) ? _985 : ((-1.0) / _985);
            float _1457 = 1.0 / _992;
            float _1458 = -_992;
            float _1410;
            do
            {
                _1225 = in.uv0.y;
                _1228 = in.uv0.x;
                if ((fma(_1458, _1228, _1225) - fma(_1458, buffer.light_coordinate.x, buffer.light_coordinate.y)) <= 0.0)
                {
                    _1410 = -1.0;
                    break;
                }
                else
                {
                    _1410 = 1.0;
                    break;
                }
            } while(false);
            float _1411;
            do
            {
                if ((fma(_1457, _1228, _1225) - fma(_1457, buffer.light_coordinate.x, buffer.light_coordinate.y)) <= 0.0)
                {
                    _1411 = -1.0;
                    break;
                }
                else
                {
                    _1411 = 1.0;
                    break;
                }
            } while(false);
            bool _1020 = _1411 >= 0.0;
            float _1416;
            if ((_1410 >= 0.0) && _1020)
            {
                _1416 = 1.0;
            }
            else
            {
                bool _1027 = _1410 <= 0.0;
                float _1417;
                if (_1020 && _1027)
                {
                    _1417 = 2.0;
                }
                else
                {
                    _1417 = ((_1411 <= 0.0) && _1027) ? 3.0 : 4.0;
                }
                _1416 = _1417;
            }
            _1412 = _1416;
        }
        float _1419;
        if (_928 == 0.0)
        {
            float _1420;
            if (_1412 == 1.0)
            {
                _1420 = in.uv0.y - buffer.light_coordinate.y;
            }
            else
            {
                float _1421;
                if (_1412 == 2.0)
                {
                    _1421 = buffer.light_coordinate.x - in.uv0.x;
                }
                else
                {
                    float _1422;
                    if (_1412 == 3.0)
                    {
                        _1422 = buffer.light_coordinate.y - in.uv0.y;
                    }
                    else
                    {
                        _1422 = in.uv0.x - buffer.light_coordinate.x;
                    }
                    _1421 = _1422;
                }
                _1420 = _1421;
            }
            _1419 = _1420;
        }
        else
        {
            float _1084 = tan(_928 * 0.01745329238474369049072265625);
            float _1086 = (-1.0) / _1084;
            float _1461 = -_1084;
            float _1095 = fma(_1461, buffer.light_coordinate.x, buffer.light_coordinate.y);
            float _1462 = 1.0 / _1084;
            float _1102 = fma(_1462, buffer.light_coordinate.x, buffer.light_coordinate.y);
            float _1423;
            if (_928 <= 45.0)
            {
                float _1424;
                if ((_1412 == 1.0) || (_1412 == 3.0))
                {
                    _1424 = abs(fma(_1461, in.uv0.x, in.uv0.y) - _1095) / sqrt(fma(_1084, _1084, 1.0));
                }
                else
                {
                    _1424 = abs(fma(_1462, in.uv0.x, in.uv0.y) - _1102) / sqrt(fma(_1086, _1086, 1.0));
                }
                _1423 = _1424;
            }
            else
            {
                float _1425;
                if ((45.0 < _928) && (_928 <= 90.0))
                {
                    float _1439;
                    if ((_1412 == 2.0) || (_1412 == 4.0))
                    {
                        _1439 = abs(fma(_1461, in.uv0.x, in.uv0.y) - _1095) / sqrt(fma(_1084, _1084, 1.0));
                    }
                    else
                    {
                        _1439 = abs(fma(_1462, in.uv0.x, in.uv0.y) - _1102) / sqrt(fma(_1086, _1086, 1.0));
                    }
                    _1425 = _1439;
                }
                else
                {
                    _1425 = _1429;
                }
                _1423 = _1425;
            }
            _1419 = _1423;
        }
        float2 _1197 = float2(buffer.scale, 1.0);
        float _1214 = 220.0 - buffer.light_radius;
        float2 _1441;
        _1441 = ((((in.uv0 - buffer.light_coordinate) * _1197) * (3.0 / fma(2.0, _1419, 1.0))) / _1197) + buffer.light_coordinate;
        for (int _1440 = 0; _1440 < 16; )
        {
            float2 _1275 = (_1441 - buffer.light_coordinate) * _1197;
            _1441 = ((_1275 * pow(pow(length(_1275 * 2.0), 1.2000000476837158203125) + 1.0, -pow(_1214 * 0.00593749992549419403076171875, 3.0))) / _1197) + buffer.light_coordinate;
            _1440++;
            continue;
        }
        _1445 = _1441;
    }
    float4 _661 = inputTexture.sample(inputTextureSmplr, _1445);
    float4 _665 = _661 * (((step(0.0, _1445.x) * step(_1445.x, 1.0)) * step(0.0, _1445.y)) * step(_1445.y, 1.0));
    float _1357 = fast::clamp(((1.0 / fast::max(fma(fast::max(fma(-buffer.light_radius, 0.0005000000237487256526947021484375, length((in.uv0 - buffer.light_coordinate) * float2(buffer.scale, 1.0))), -0.980000019073486328125), 0.5 / fast::max(buffer.light_radius * 0.0005000000237487256526947021484375, 9.9999997473787516355514526367188e-05), 1.0), 9.9999997473787516355514526367188e-05)) * fma(-buffer.light_warpSoftness, 0.008333333767950534820556640625, 1.0)) * buffer.light_intensity, -255.0, 255.0);
    float _1446;
    if (buffer.light_enhance < 0.5)
    {
        _1446 = fast::clamp(_1357, 0.0, 1.0);
    }
    else
    {
        _1446 = _1357;
    }
    float4 _1448;
    if (buffer.light_colorSource < 0.5)
    {
        float3 _691 = buffer.light_color * _1446;
        float4 _1405 = _665;
        _1405.x = _691.x;
        float4 _1407 = _1405;
        _1407.y = _691.y;
        float4 _1409 = _1407;
        _1409.z = _691.z;
        _1448 = _1409;
    }
    else
    {
        _1448 = _665 * _1446;
    }
    if (buffer.light_transferMode < 0.5)
    {
        out.gl_FragColor = _1448;
    }
    else
    {
        if (buffer.light_transferMode < 1.5)
        {
            out.gl_FragColor = _1448 + _626;
        }
        else
        {
            if (buffer.light_transferMode < 2.5)
            {
                out.gl_FragColor = fast::max(_1448, _626);
            }
            else
            {
                if (buffer.light_transferMode < 3.5)
                {
                    out.gl_FragColor = fma(_1448 - float4(1.0), float4(1.0) - _626, float4(1.0));
                }
                else
                {
                    out.gl_FragColor = _1448;
                }
            }
        }
    }
    return out;
}

