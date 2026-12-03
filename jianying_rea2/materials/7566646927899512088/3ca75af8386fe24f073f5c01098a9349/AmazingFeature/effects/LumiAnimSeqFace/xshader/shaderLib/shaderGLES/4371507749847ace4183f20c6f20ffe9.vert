
uniform int u_yFlip;
uniform vec2 u_pivot;
uniform vec2 u_seqTexSize;
uniform float u_scale;
uniform float u_angle;
uniform mat4 u_MVP;
uniform int AEPlugin;
uniform int u_texFlag;
uniform vec2 u_center;
uniform vec2 u_compScale;

varying vec2 fTexCoord;
attribute vec2 texcoord0;
attribute vec2 position;

mat2 _f0(float _p0)
{
    float _16 = cos(_p0);
    float _19 = sin(_p0);
    return mat2(vec2(_16, _19), vec2(-_19, _16));
}

void main()
{
    fTexCoord.x = texcoord0.x;
    fTexCoord.y = texcoord0.y;
    if (u_yFlip == 1)
    {
        fTexCoord.y = 1.0 - texcoord0.y;
    }
    vec2 _79 = vec2(max(u_seqTexSize.x, u_seqTexSize.y));
    vec2 _80 = (((u_pivot * 2.0) - vec2(1.0)) * u_seqTexSize) / _79;
    float param = u_angle;
    vec4 _t4 = u_MVP * vec4((((position - _80) * u_scale) * _f0(param)) + _80, 0.0, 1.0);
    if ((AEPlugin == 1) || (u_texFlag == 1))
    {
        float param_1 = u_angle;
        _t4 = u_MVP * vec4((((((position * u_seqTexSize) / _79) - _80) * u_scale) * _f0(param_1)) + _80, 0.0, 1.0);
    }
    vec4 _145 = _t4;
    float _149 = _t4.w;
    vec3 _151 = _145.xyz / vec3(_149);
    _t4.x = _151.x;
    _t4.y = _151.y;
    _t4.z = _151.z;
    _t4.w = 1.0;
    vec2 _166 = (u_center - vec2(0.5)) * 2.0;
    vec4 _167 = _t4;
    vec2 _175 = ((_167.xy - _166) * u_compScale) + _166;
    _t4.x = _175.x;
    _t4.y = _175.y;
    gl_Position = _t4;
}

