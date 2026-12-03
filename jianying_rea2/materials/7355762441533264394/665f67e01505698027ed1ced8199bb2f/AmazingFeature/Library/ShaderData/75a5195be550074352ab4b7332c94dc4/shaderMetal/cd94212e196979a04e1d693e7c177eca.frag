#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

struct buffer_t
{
    int u_inverseGammaCorrection;
    float u_gamma;
    float u_sampleX;
    float u_sigmaX;
    float u_stepX;
    int u_borderType;
    int u_blurAlpha;
};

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
    do
    {
        if (buffer.u_sampleX < 9.9999997473787516355514526367188e-06)
        {
            out.gl_FragColor = u_inputTexture.sample(u_inputTextureSmplr, in.uv0);
            break;
        }
        float4 _309 = u_inputTexture.sample(u_inputTextureSmplr, in.uv0);
        bool _311 = buffer.u_inverseGammaCorrection == 1;
        float4 _547;
        if (_311)
        {
            float3 _317 = pow(_309.xyz, float3(buffer.u_gamma));
            float4 _481 = _309;
            _481.x = _317.x;
            float4 _483 = _481;
            _483.y = _317.y;
            float4 _485 = _483;
            _485.z = _317.z;
            _547 = _485;
        }
        else
        {
            _547 = _309;
        }
        float _334 = buffer.u_sigmaX * buffer.u_sigmaX;
        float2 _549;
        float4 _552;
        float _554;
        _554 = 1.0;
        _552 = _547 * 1.0;
        _549 = in.uv0;
        float2 _603;
        float4 _610;
        float _614;
        for (int _548 = 1; _548 <= 1024; _554 = _614, _552 = _610, _549 = _603, _548++)
        {
            float _115 = float(_548);
            if (_115 > buffer.u_sampleX)
            {
                break;
            }
            float _126 = _115 * buffer.u_stepX;
            float _347 = exp((((-0.5) * _126) * _126) / _334);
            float _137 = fma(-_115, buffer.u_stepX, in.uv0.x);
            float2 _487 = _549;
            _487.x = _137;
            float2 _561;
            float4 _570;
            float _575;
            if (_137 < 0.0)
            {
                float2 _562;
                float4 _571;
                float _576;
                if (buffer.u_borderType == 1)
                {
                    float2 _490 = _487;
                    _490.x = 0.0;
                    float4 _353 = u_inputTexture.sample(u_inputTextureSmplr, _490);
                    float4 _558;
                    if (_311)
                    {
                        float3 _361 = pow(_353.xyz, float3(buffer.u_gamma));
                        float4 _492 = _353;
                        _492.x = _361.x;
                        float4 _494 = _492;
                        _494.y = _361.y;
                        float4 _496 = _494;
                        _496.z = _361.z;
                        _558 = _496;
                    }
                    else
                    {
                        _558 = _353;
                    }
                    _576 = _554 + _347;
                    _571 = _552 + (_558 * _347);
                    _562 = _490;
                }
                else
                {
                    float2 _564;
                    float4 _572;
                    float _577;
                    if (buffer.u_borderType == 2)
                    {
                        _577 = _554 + _347;
                        _572 = _552;
                        _564 = _487;
                    }
                    else
                    {
                        float2 _565;
                        float4 _573;
                        float _578;
                        if (buffer.u_borderType == 3)
                        {
                            float2 _499 = _487;
                            _499.x = -_137;
                            float4 _375 = u_inputTexture.sample(u_inputTextureSmplr, _499);
                            float4 _555;
                            if (_311)
                            {
                                float3 _383 = pow(_375.xyz, float3(buffer.u_gamma));
                                float4 _501 = _375;
                                _501.x = _383.x;
                                float4 _503 = _501;
                                _503.y = _383.y;
                                float4 _505 = _503;
                                _505.z = _383.z;
                                _555 = _505;
                            }
                            else
                            {
                                _555 = _375;
                            }
                            _578 = _554 + _347;
                            _573 = _552 + (_555 * _347);
                            _565 = _499;
                        }
                        else
                        {
                            _578 = _554;
                            _573 = _552;
                            _565 = _487;
                        }
                        _577 = _578;
                        _572 = _573;
                        _564 = _565;
                    }
                    _576 = _577;
                    _571 = _572;
                    _562 = _564;
                }
                _575 = _576;
                _570 = _571;
                _561 = _562;
            }
            else
            {
                float4 _397 = u_inputTexture.sample(u_inputTextureSmplr, _487);
                float4 _550;
                if (_311)
                {
                    float3 _405 = pow(_397.xyz, float3(buffer.u_gamma));
                    float4 _507 = _397;
                    _507.x = _405.x;
                    float4 _509 = _507;
                    _509.y = _405.y;
                    float4 _511 = _509;
                    _511.z = _405.z;
                    _550 = _511;
                }
                else
                {
                    _550 = _397;
                }
                _575 = _554 + _347;
                _570 = _552 + (_550 * _347);
                _561 = _487;
            }
            float _203 = fma(_115, buffer.u_stepX, in.uv0.x);
            float2 _513 = _561;
            _513.x = _203;
            if (_203 > 1.0)
            {
                float2 _604;
                float4 _611;
                float _615;
                if (buffer.u_borderType == 1)
                {
                    float2 _516 = _513;
                    _516.x = 1.0;
                    float4 _419 = u_inputTexture.sample(u_inputTextureSmplr, _516);
                    float4 _582;
                    if (_311)
                    {
                        float3 _427 = pow(_419.xyz, float3(buffer.u_gamma));
                        float4 _518 = _419;
                        _518.x = _427.x;
                        float4 _520 = _518;
                        _520.y = _427.y;
                        float4 _522 = _520;
                        _522.z = _427.z;
                        _582 = _522;
                    }
                    else
                    {
                        _582 = _419;
                    }
                    _615 = _575 + _347;
                    _611 = _570 + (_582 * _347);
                    _604 = _516;
                }
                else
                {
                    float2 _606;
                    float4 _612;
                    float _616;
                    if (buffer.u_borderType == 2)
                    {
                        _616 = _575 + _347;
                        _612 = _570;
                        _606 = _513;
                    }
                    else
                    {
                        float2 _607;
                        float4 _613;
                        float _617;
                        if (buffer.u_borderType == 3)
                        {
                            float2 _525 = _513;
                            _525.x = 2.0 - _203;
                            float4 _441 = u_inputTexture.sample(u_inputTextureSmplr, _525);
                            float4 _579;
                            if (_311)
                            {
                                float3 _449 = pow(_441.xyz, float3(buffer.u_gamma));
                                float4 _527 = _441;
                                _527.x = _449.x;
                                float4 _529 = _527;
                                _529.y = _449.y;
                                float4 _531 = _529;
                                _531.z = _449.z;
                                _579 = _531;
                            }
                            else
                            {
                                _579 = _441;
                            }
                            _617 = _575 + _347;
                            _613 = _570 + (_579 * _347);
                            _607 = _525;
                        }
                        else
                        {
                            _617 = _575;
                            _613 = _570;
                            _607 = _513;
                        }
                        _616 = _617;
                        _612 = _613;
                        _606 = _607;
                    }
                    _615 = _616;
                    _611 = _612;
                    _604 = _606;
                }
                _614 = _615;
                _610 = _611;
                _603 = _604;
            }
            else
            {
                float4 _463 = u_inputTexture.sample(u_inputTextureSmplr, _513);
                float4 _568;
                if (_311)
                {
                    float3 _471 = pow(_463.xyz, float3(buffer.u_gamma));
                    float4 _533 = _463;
                    _533.x = _471.x;
                    float4 _535 = _533;
                    _535.y = _471.y;
                    float4 _537 = _535;
                    _537.z = _471.z;
                    _568 = _537;
                }
                else
                {
                    _568 = _463;
                }
                _614 = _575 + _347;
                _610 = _570 + (_568 * _347);
                _603 = _513;
            }
        }
        float4 _270 = _552 / float4(_554);
        float4 _601;
        if (_311)
        {
            float3 _280 = pow(_270.xyz, float3(1.0 / buffer.u_gamma));
            float4 _539 = _270;
            _539.x = _280.x;
            float4 _541 = _539;
            _541.y = _280.y;
            float4 _543 = _541;
            _543.z = _280.z;
            _601 = _543;
        }
        else
        {
            _601 = _270;
        }
        float4 _602;
        if (buffer.u_blurAlpha == 0)
        {
            float4 _546 = _601;
            _546.w = _547.w;
            _602 = _546;
        }
        else
        {
            _602 = _601;
        }
        out.gl_FragColor = _602;
        break;
    } while(false);
    return out;
}

