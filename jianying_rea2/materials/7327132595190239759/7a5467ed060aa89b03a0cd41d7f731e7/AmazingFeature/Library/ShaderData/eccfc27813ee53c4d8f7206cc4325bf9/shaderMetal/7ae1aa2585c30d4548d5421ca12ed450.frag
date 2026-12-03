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
    float u_Brightness;
    float u_Contrast;
    float4 u_ScreenParams;
    float2 u_Scale;
    float u_Range;
    float u_type;
    float u_fix_type;
    float motion_tile_type;
};

struct main0_out
{
    float4 gl_FragColor [[color(0)]];
};

struct main0_in
{
    float2 uv0 [[user(uv0)]];
};

fragment main0_out main0(main0_in in [[stage_in]], constant buffer_t& buffer, texture2d<float> noiseTexture [[texture(0)]], texture2d<float> inputImageTexture [[texture(1)]], sampler noiseTextureSmplr [[sampler(0)]], sampler inputImageTextureSmplr [[sampler(1)]])
{
    main0_out out = {};
    float _84 = 1.0 - in.uv0.y;
    float4 _87 = noiseTexture.sample(noiseTextureSmplr, float2(in.uv0.x, _84));
    float _987 = fma(((_87.x + buffer.u_Brightness) - 0.5) * buffer.u_Contrast, 10.0, 0.5);
    float _125 = ((fma(((_87.y + buffer.u_Brightness) - 0.5) * buffer.u_Contrast, 10.0, 0.5) - 0.5) * buffer.u_ScreenParams.x) / buffer.u_ScreenParams.y;
    float _136 = fast::clamp(buffer.u_Scale.x, 0.00999999977648258209228515625, 1.0) * buffer.u_Range;
    float2 _1120;
    if (buffer.u_type < 0.5)
    {
        _1120 = float2(fma(_987 - 0.5, _136, in.uv0.x), fma(_125, _136, in.uv0.y));
    }
    else
    {
        float2 _1121;
        if (buffer.u_type < 1.5)
        {
            _1121 = float2(fma(_987 - 0.5, _136, in.uv0.x), in.uv0.y);
        }
        else
        {
            float2 _1122;
            if (buffer.u_type < 2.5)
            {
                _1122 = float2(in.uv0.x, fma(_125, _136, in.uv0.y));
            }
            else
            {
                _1122 = float2(fma(_987 - 0.5, _136, in.uv0.x), fma(_125, _136, in.uv0.y));
            }
            _1121 = _1122;
        }
        _1120 = _1121;
    }
    float2 _1168;
    if (buffer.u_fix_type < 0.5)
    {
        _1168 = _1120;
    }
    else
    {
        float2 _1169;
        if (buffer.u_fix_type < 1.5)
        {
            float2 _1165;
            if (in.uv0.x < 0.25)
            {
                float2 _1030 = _1120;
                _1030.x = mix(in.uv0.x, _1120.x, smoothstep(0.0, 0.25, in.uv0.x));
                _1165 = _1030;
            }
            else
            {
                _1165 = _1120;
            }
            float2 _1166;
            if (in.uv0.x > 0.75)
            {
                float2 _1033 = _1165;
                _1033.x = mix(in.uv0.x, _1165.x, smoothstep(0.0, 0.25, 1.0 - in.uv0.x));
                _1166 = _1033;
            }
            else
            {
                _1166 = _1165;
            }
            float2 _1167;
            if (in.uv0.y < 0.25)
            {
                float2 _1036 = _1166;
                _1036.y = mix(in.uv0.y, _1166.y, smoothstep(0.0, 0.25, in.uv0.y));
                _1167 = _1036;
            }
            else
            {
                _1167 = _1166;
            }
            float2 _1170;
            if (in.uv0.y > 0.75)
            {
                float2 _1039 = _1167;
                _1039.y = mix(in.uv0.y, _1167.y, smoothstep(0.0, 0.25, _84));
                _1170 = _1039;
            }
            else
            {
                _1170 = _1167;
            }
            _1169 = _1170;
        }
        else
        {
            float2 _1171;
            if (buffer.u_fix_type < 2.5)
            {
                float2 _1172;
                if (fast::clamp(_1120.x, 0.0, 1.0) == _1120.x)
                {
                    float2 _1164;
                    if (in.uv0.y < 0.25)
                    {
                        float2 _1044 = _1120;
                        _1044.y = mix(in.uv0.y, _1120.y, smoothstep(0.0, 0.25, in.uv0.y));
                        _1164 = _1044;
                    }
                    else
                    {
                        _1164 = _1120;
                    }
                    float2 _1173;
                    if (in.uv0.y > 0.75)
                    {
                        float2 _1047 = _1164;
                        _1047.y = mix(in.uv0.y, _1164.y, smoothstep(0.0, 0.25, _84));
                        _1173 = _1047;
                    }
                    else
                    {
                        _1173 = _1164;
                    }
                    _1172 = _1173;
                }
                else
                {
                    _1172 = _1120;
                }
                _1171 = _1172;
            }
            else
            {
                float2 _1174;
                if (buffer.u_fix_type < 3.5)
                {
                    float2 _1175;
                    if (fast::clamp(_1120.y, 0.0, 1.0) == _1120.y)
                    {
                        float2 _1163;
                        if (in.uv0.x < 0.25)
                        {
                            float2 _1052 = _1120;
                            _1052.x = mix(in.uv0.x, _1120.x, smoothstep(0.0, 0.25, in.uv0.x));
                            _1163 = _1052;
                        }
                        else
                        {
                            _1163 = _1120;
                        }
                        float2 _1176;
                        if (in.uv0.x > 0.75)
                        {
                            float2 _1055 = _1163;
                            _1055.x = mix(in.uv0.x, _1163.x, smoothstep(0.0, 0.25, 1.0 - in.uv0.x));
                            _1176 = _1055;
                        }
                        else
                        {
                            _1176 = _1163;
                        }
                        _1175 = _1176;
                    }
                    else
                    {
                        _1175 = _1120;
                    }
                    _1174 = _1175;
                }
                else
                {
                    float2 _1177;
                    if (buffer.u_fix_type < 4.5)
                    {
                        bool _390 = _1120.x <= 1.0;
                        bool _399;
                        if (_390)
                        {
                            _399 = fast::clamp(_1120.y, 0.0, 1.0) == _1120.y;
                        }
                        else
                        {
                            _399 = _390;
                        }
                        float2 _1178;
                        if (_399)
                        {
                            float2 _1179;
                            if (in.uv0.x < 0.25)
                            {
                                float2 _1061 = _1120;
                                _1061.x = mix(in.uv0.x, _1120.x, smoothstep(0.0, 0.25, in.uv0.x));
                                _1179 = _1061;
                            }
                            else
                            {
                                _1179 = _1120;
                            }
                            _1178 = _1179;
                        }
                        else
                        {
                            _1178 = _1120;
                        }
                        _1177 = _1178;
                    }
                    else
                    {
                        float2 _1180;
                        if (buffer.u_fix_type < 5.5)
                        {
                            bool _426 = _1120.x >= 0.0;
                            bool _435;
                            if (_426)
                            {
                                _435 = fast::clamp(_1120.y, 0.0, 1.0) == _1120.y;
                            }
                            else
                            {
                                _435 = _426;
                            }
                            float2 _1181;
                            if (_435)
                            {
                                float2 _1182;
                                if (in.uv0.x > 0.75)
                                {
                                    float2 _1067 = _1120;
                                    _1067.x = mix(in.uv0.x, _1120.x, smoothstep(0.0, 0.25, 1.0 - in.uv0.x));
                                    _1182 = _1067;
                                }
                                else
                                {
                                    _1182 = _1120;
                                }
                                _1181 = _1182;
                            }
                            else
                            {
                                _1181 = _1120;
                            }
                            _1180 = _1181;
                        }
                        else
                        {
                            float2 _1183;
                            if (buffer.u_fix_type < 6.5)
                            {
                                bool _463 = _1120.y >= 0.0;
                                bool _472;
                                if (_463)
                                {
                                    _472 = fast::clamp(_1120.x, 0.0, 1.0) == _1120.x;
                                }
                                else
                                {
                                    _472 = _463;
                                }
                                float2 _1184;
                                if (_472)
                                {
                                    float2 _1185;
                                    if (in.uv0.y > 0.75)
                                    {
                                        float2 _1073 = _1120;
                                        _1073.y = mix(in.uv0.y, _1120.y, smoothstep(0.0, 0.25, _84));
                                        _1185 = _1073;
                                    }
                                    else
                                    {
                                        _1185 = _1120;
                                    }
                                    _1184 = _1185;
                                }
                                else
                                {
                                    _1184 = _1120;
                                }
                                _1183 = _1184;
                            }
                            else
                            {
                                float2 _1186;
                                if (buffer.u_fix_type < 7.5)
                                {
                                    bool _500 = _1120.y <= 1.0;
                                    bool _509;
                                    if (_500)
                                    {
                                        _509 = fast::clamp(_1120.x, 0.0, 1.0) == _1120.x;
                                    }
                                    else
                                    {
                                        _509 = _500;
                                    }
                                    float2 _1187;
                                    if (_509)
                                    {
                                        float2 _1188;
                                        if (in.uv0.y < 0.25)
                                        {
                                            float2 _1079 = _1120;
                                            _1079.y = mix(in.uv0.y, _1120.y, smoothstep(0.0, 0.25, in.uv0.y));
                                            _1188 = _1079;
                                        }
                                        else
                                        {
                                            _1188 = _1120;
                                        }
                                        _1187 = _1188;
                                    }
                                    else
                                    {
                                        _1187 = _1120;
                                    }
                                    _1186 = _1187;
                                }
                                else
                                {
                                    float2 _1189;
                                    if (buffer.u_fix_type < 8.5)
                                    {
                                        float2 _1147;
                                        if (in.uv0.x < 0.25)
                                        {
                                            float2 _1082 = _1120;
                                            _1082.x = mix(in.uv0.x, _1120.x, smoothstep(0.0, 0.25, in.uv0.x));
                                            _1147 = _1082;
                                        }
                                        else
                                        {
                                            _1147 = _1120;
                                        }
                                        float2 _1148;
                                        if (in.uv0.x > 0.75)
                                        {
                                            float2 _1085 = _1147;
                                            _1085.x = mix(in.uv0.x, _1147.x, smoothstep(0.0, 0.25, 1.0 - in.uv0.x));
                                            _1148 = _1085;
                                        }
                                        else
                                        {
                                            _1148 = _1147;
                                        }
                                        float2 _1149;
                                        if (in.uv0.y < 0.25)
                                        {
                                            float2 _1088 = _1148;
                                            _1088.y = mix(in.uv0.y, _1148.y, smoothstep(0.0, 0.25, in.uv0.y));
                                            _1149 = _1088;
                                        }
                                        else
                                        {
                                            _1149 = _1148;
                                        }
                                        float2 _1157;
                                        if (in.uv0.y > 0.75)
                                        {
                                            float2 _1091 = _1149;
                                            _1091.y = mix(in.uv0.y, _1149.y, smoothstep(0.0, 0.25, _84));
                                            _1157 = _1091;
                                        }
                                        else
                                        {
                                            _1157 = _1149;
                                        }
                                        float _1150;
                                        if (in.uv0.x < 0.100000001490116119384765625)
                                        {
                                            _1150 = fast::min(1.0, in.uv0.x * 10.0);
                                        }
                                        else
                                        {
                                            _1150 = 1.0;
                                        }
                                        float _1151;
                                        if (in.uv0.x > 0.89999997615814208984375)
                                        {
                                            _1151 = fast::min(_1150, (1.0 - in.uv0.x) * 10.0);
                                        }
                                        else
                                        {
                                            _1151 = _1150;
                                        }
                                        float _1152;
                                        if (in.uv0.y < 0.100000001490116119384765625)
                                        {
                                            _1152 = fast::min(_1151, in.uv0.y * 10.0);
                                        }
                                        else
                                        {
                                            _1152 = _1151;
                                        }
                                        float _1158;
                                        if (in.uv0.y > 0.89999997615814208984375)
                                        {
                                            _1158 = fast::min(_1152, _84 * 10.0);
                                        }
                                        else
                                        {
                                            _1158 = _1152;
                                        }
                                        _1189 = mix(in.uv0, _1157, float2(_1158));
                                    }
                                    else
                                    {
                                        float2 _1190;
                                        if (buffer.u_fix_type < 9.5)
                                        {
                                            float2 _1141;
                                            if (in.uv0.y < 0.25)
                                            {
                                                float2 _1094 = _1120;
                                                _1094.y = mix(in.uv0.y, _1120.y, smoothstep(0.0, 0.25, in.uv0.y));
                                                _1141 = _1094;
                                            }
                                            else
                                            {
                                                _1141 = _1120;
                                            }
                                            float2 _1145;
                                            if (in.uv0.y > 0.75)
                                            {
                                                float2 _1097 = _1141;
                                                _1097.y = mix(in.uv0.y, _1141.y, smoothstep(0.0, 0.25, _84));
                                                _1145 = _1097;
                                            }
                                            else
                                            {
                                                _1145 = _1141;
                                            }
                                            float _1142;
                                            if (in.uv0.y < 0.100000001490116119384765625)
                                            {
                                                _1142 = fast::min(1.0, in.uv0.y * 10.0);
                                            }
                                            else
                                            {
                                                _1142 = 1.0;
                                            }
                                            float _1146;
                                            if (in.uv0.y > 0.89999997615814208984375)
                                            {
                                                _1146 = fast::min(_1142, _84 * 10.0);
                                            }
                                            else
                                            {
                                                _1146 = _1142;
                                            }
                                            _1190 = mix(in.uv0, _1145, float2(_1146));
                                        }
                                        else
                                        {
                                            float2 _1191;
                                            if (buffer.u_fix_type < 10.5)
                                            {
                                                float2 _1135;
                                                if (in.uv0.x < 0.25)
                                                {
                                                    float2 _1100 = _1120;
                                                    _1100.x = mix(in.uv0.x, _1120.x, smoothstep(0.0, 0.25, in.uv0.x));
                                                    _1135 = _1100;
                                                }
                                                else
                                                {
                                                    _1135 = _1120;
                                                }
                                                float2 _1139;
                                                if (in.uv0.x > 0.75)
                                                {
                                                    float2 _1103 = _1135;
                                                    _1103.x = mix(in.uv0.x, _1135.x, smoothstep(0.0, 0.25, 1.0 - in.uv0.x));
                                                    _1139 = _1103;
                                                }
                                                else
                                                {
                                                    _1139 = _1135;
                                                }
                                                float _1136;
                                                if (in.uv0.x < 0.100000001490116119384765625)
                                                {
                                                    _1136 = fast::min(1.0, in.uv0.x * 10.0);
                                                }
                                                else
                                                {
                                                    _1136 = 1.0;
                                                }
                                                float _1140;
                                                if (in.uv0.x > 0.89999997615814208984375)
                                                {
                                                    _1140 = fast::min(_1136, (1.0 - in.uv0.x) * 10.0);
                                                }
                                                else
                                                {
                                                    _1140 = _1136;
                                                }
                                                _1191 = mix(in.uv0, _1139, float2(_1140));
                                            }
                                            else
                                            {
                                                float2 _1192;
                                                if (buffer.u_fix_type < 11.5)
                                                {
                                                    float2 _1133;
                                                    if (in.uv0.x < 0.25)
                                                    {
                                                        float2 _1106 = _1120;
                                                        _1106.x = mix(in.uv0.x, _1120.x, smoothstep(0.0, 0.25, in.uv0.x));
                                                        _1133 = _1106;
                                                    }
                                                    else
                                                    {
                                                        _1133 = _1120;
                                                    }
                                                    float _1134;
                                                    if (in.uv0.x < 0.100000001490116119384765625)
                                                    {
                                                        _1134 = fast::min(1.0, in.uv0.x * 10.0);
                                                    }
                                                    else
                                                    {
                                                        _1134 = 1.0;
                                                    }
                                                    _1192 = mix(in.uv0, _1133, float2(_1134));
                                                }
                                                else
                                                {
                                                    float2 _1193;
                                                    if (buffer.u_fix_type < 12.5)
                                                    {
                                                        float2 _1130;
                                                        if (in.uv0.x > 0.75)
                                                        {
                                                            float2 _1109 = _1120;
                                                            _1109.x = mix(in.uv0.x, _1120.x, smoothstep(0.0, 0.25, 1.0 - in.uv0.x));
                                                            _1130 = _1109;
                                                        }
                                                        else
                                                        {
                                                            _1130 = _1120;
                                                        }
                                                        float _1131;
                                                        if (in.uv0.x > 0.89999997615814208984375)
                                                        {
                                                            _1131 = fast::min(1.0, (1.0 - in.uv0.x) * 10.0);
                                                        }
                                                        else
                                                        {
                                                            _1131 = 1.0;
                                                        }
                                                        _1193 = mix(in.uv0, _1130, float2(_1131));
                                                    }
                                                    else
                                                    {
                                                        float2 _1194;
                                                        if (buffer.u_fix_type < 13.5)
                                                        {
                                                            float2 _1127;
                                                            if (in.uv0.y > 0.75)
                                                            {
                                                                float2 _1112 = _1120;
                                                                _1112.y = mix(in.uv0.y, _1120.y, smoothstep(0.0, 0.25, _84));
                                                                _1127 = _1112;
                                                            }
                                                            else
                                                            {
                                                                _1127 = _1120;
                                                            }
                                                            float _1128;
                                                            if (in.uv0.y > 0.89999997615814208984375)
                                                            {
                                                                _1128 = fast::min(1.0, _84 * 10.0);
                                                            }
                                                            else
                                                            {
                                                                _1128 = 1.0;
                                                            }
                                                            _1194 = mix(in.uv0, _1127, float2(_1128));
                                                        }
                                                        else
                                                        {
                                                            float2 _1195;
                                                            if (buffer.u_fix_type < 14.5)
                                                            {
                                                                float2 _1124;
                                                                if (in.uv0.y < 0.25)
                                                                {
                                                                    float2 _1115 = _1120;
                                                                    _1115.y = mix(in.uv0.y, _1120.y, smoothstep(0.0, 0.25, in.uv0.y));
                                                                    _1124 = _1115;
                                                                }
                                                                else
                                                                {
                                                                    _1124 = _1120;
                                                                }
                                                                float _1125;
                                                                if (in.uv0.y < 0.100000001490116119384765625)
                                                                {
                                                                    _1125 = fast::min(1.0, in.uv0.y * 10.0);
                                                                }
                                                                else
                                                                {
                                                                    _1125 = 1.0;
                                                                }
                                                                _1195 = mix(in.uv0, _1124, float2(_1125));
                                                            }
                                                            else
                                                            {
                                                                _1195 = _1120;
                                                            }
                                                            _1194 = _1195;
                                                        }
                                                        _1193 = _1194;
                                                    }
                                                    _1192 = _1193;
                                                }
                                                _1191 = _1192;
                                            }
                                            _1190 = _1191;
                                        }
                                        _1189 = _1190;
                                    }
                                    _1186 = _1189;
                                }
                                _1183 = _1186;
                            }
                            _1180 = _1183;
                        }
                        _1177 = _1180;
                    }
                    _1174 = _1177;
                }
                _1171 = _1174;
            }
            _1169 = _1171;
        }
        _1168 = _1169;
    }
    float2 _1196;
    float _1198;
    if (buffer.motion_tile_type < 0.5)
    {
        _1198 = ((step(0.0, _1168.x) * step(_1168.x, 1.0)) * step(0.0, _1168.y)) * step(_1168.y, 1.0);
        _1196 = _1168;
    }
    else
    {
        float2 _1197;
        if (buffer.motion_tile_type < 1.5)
        {
            _1197 = fract(_1168);
        }
        else
        {
            _1197 = abs(mod(_1168 - float2(1.0), float2(2.0)) - float2(1.0));
        }
        _1198 = 1.0;
        _1196 = _1197;
    }
    out.gl_FragColor = inputImageTexture.sample(inputImageTextureSmplr, _1196) * _1198;
    return out;
}

