precision highp float;
precision highp int;

uniform mediump sampler2D u_inputTexture;
uniform vec4 u_ScreenParams;
uniform float ints;

varying vec2 v_uv;

void main()
{
    vec4 _t0 = texture2D(u_inputTexture, v_uv);
    float _t1 = 0.0;
    float _t2 = 0.0;
    float _36 = u_ScreenParams.y / u_ScreenParams.x;
    if (_36 > 1.55555999279022216796875)
    {
        _t2 = 0.140625;
    }
    else
    {
        if (_36 > 1.1111099720001220703125)
        {
            _t2 = 0.14374999701976776123046875;
        }
        else
        {
            if (_36 > 0.8888900279998779296875)
            {
                _t2 = 0.138888895511627197265625;
            }
            else
            {
                if (_36 > 0.625)
                {
                    _t2 = 0.138888895511627197265625;
                }
                else
                {
                    _t2 = 0.138888895511627197265625;
                }
            }
        }
    }
    float _67 = _t2;
    float _68 = _67 * ints;
    _t2 = _68;
    bool _73 = v_uv.y <= _68;
    bool _83;
    if (!_73)
    {
        _83 = v_uv.y >= (1.0 - _t2);
    }
    else
    {
        _83 = _73;
    }
    if (_83)
    {
        _t1 = 0.0;
    }
    else
    {
        _t1 = 1.0;
    }
    vec4 _89 = _t0;
    vec3 _91 = _89.xyz * _t1;
    _t0.x = _91.x;
    _t0.y = _91.y;
    _t0.z = _91.z;
    gl_FragData[0] = _t0;
}

