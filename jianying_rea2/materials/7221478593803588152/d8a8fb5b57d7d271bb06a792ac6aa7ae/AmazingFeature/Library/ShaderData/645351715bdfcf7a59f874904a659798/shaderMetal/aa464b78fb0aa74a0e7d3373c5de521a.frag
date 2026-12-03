#include <metal_stdlib>
#include <simd/simd.h>

using namespace metal;

struct buffer_t
{
    float4 u_ScreenParams;
    float2 inCornerPosition;
    float2 inFoldPosition;
    float foldRadius;
    float b_scale;
    float2 back_offset;
};

constant float4 _1283 = {};

struct main0_out
{
    float4 gl_FragColor [[color(0)]];
};

struct main0_in
{
    float2 uv0 [[user(uv0)]];
};

fragment main0_out main0(main0_in in [[stage_in]], constant buffer_t& buffer, texture2d<float> inputTex [[texture(0)]], sampler inputTexSmplr [[sampler(0)]])
{
    main0_out out = {};
    float2 _606 = (((in.uv0 - float2(0.5)) / float2(buffer.b_scale)) + buffer.back_offset) + float2(0.5);
    float _693 = buffer.u_ScreenParams.x / buffer.u_ScreenParams.y;
    float2 _696 = float2(1.0 / _693, 1.0);
    float2 _1202 = _606;
    _1202.x = _606.x * _693;
    float2 _714 = float2(buffer.inFoldPosition.x, buffer.u_ScreenParams.y - buffer.inFoldPosition.y);
    float2 _720 = (_714 * float2(_693, 1.0)) / buffer.u_ScreenParams.xy;
    float2 _726 = fast::normalize((_714 - buffer.inCornerPosition) + float2(0.001000000047497451305389404296875));
    float _733 = _726.x;
    float _740 = _733 + 9.9999997473787516355514526367188e-06;
    float2 _743 = _720 - ((_726 * fma(-_693, fast::max(sign(_733 - (-9.9999997473787516355514526367188e-06)), 0.0), _720.x)) / float2(_740));
    float _773 = dot(_743 - _1202, _726) - (length(_720 - _743) + (fma(buffer.inCornerPosition.x / buffer.u_ScreenParams.x, _693, -(_693 * fast::max(sign(9.9999997473787516355514526367188e-06 - _733), 0.0))) / _740));
    float2 _778 = _1202 + (_726 * _773);
    float4 _1274;
    if (_773 > buffer.foldRadius)
    {
        _1274 = float4(0.0);
    }
    else
    {
        float4 _1275;
        if (_773 > 9.9999997473787516355514526367188e-06)
        {
            float _790 = asin(_773 / buffer.foldRadius);
            float2 _797 = _778 - ((_726 * _790) * buffer.foldRadius);
            float2 _805 = _778 - ((_726 * (3.1415927410125732421875 - _790)) * buffer.foldRadius);
            float _807 = _805.x;
            bool _810 = _807 < (_693 + 9.9999997473787516355514526367188e-06);
            bool _816;
            if (_810)
            {
                _816 = _805.y < 1.000010013580322265625;
            }
            else
            {
                _816 = _810;
            }
            bool _822;
            if (_816)
            {
                _822 = _807 > 0.0;
            }
            else
            {
                _822 = _816;
            }
            bool _828;
            if (_822)
            {
                _828 = _805.y > 0.0;
            }
            else
            {
                _828 = _822;
            }
            float4 _1276;
            if (_828)
            {
                float2 _833 = _797 * _696;
                float _1099 = _833.x;
                float _1106 = _833.y;
                float4 _839 = inputTex.sample(inputTexSmplr, _833) * (((step(0.0, _1099) * step(_1099, 1.0)) * step(0.0, _1106)) * step(_1106, 1.0));
                float2 _843 = _805 * _696;
                float _1116 = _843.x;
                float _1123 = _843.y;
                float4 _849 = inputTex.sample(inputTexSmplr, _843) * (((step(0.0, _1116) * step(_1116, 1.0)) * step(0.0, _1123)) * step(_1123, 1.0));
                float _859 = (buffer.foldRadius - _773) / buffer.foldRadius;
                float _864 = _849.w;
                float3 _869 = _849.xyz + float3((smoothstep(0.0, 1.0, _859) * 0.300000011920928955078125) * _864);
                float4 _1224 = _1283;
                _1224.x = _869.x;
                float4 _1226 = _1224;
                _1226.y = _869.y;
                float4 _1228 = _1226;
                _1228.z = _869.z;
                float4 _893 = float4(mix(_839.xyz, _1228.xyz, float3(_864)), fast::max(_864, _839.w));
                float3 _902 = _893.xyz * pow(_859, 0.20000000298023223876953125);
                float4 _1233 = _893;
                _1233.x = _902.x;
                float4 _1235 = _1233;
                _1235.y = _902.y;
                float4 _1237 = _1235;
                _1237.z = _902.z;
                _1276 = _1237;
            }
            else
            {
                float2 _913 = _797 * _696;
                float _1133 = _913.x;
                float _1140 = _913.y;
                float4 _919 = inputTex.sample(inputTexSmplr, _913) * (((step(0.0, _1133) * step(_1133, 1.0)) * step(0.0, _1140)) * step(_1140, 1.0));
                float3 _928 = _919.xyz * pow((buffer.foldRadius - _773) / buffer.foldRadius, 0.20000000298023223876953125);
                float4 _1243 = _919;
                _1243.x = _928.x;
                float4 _1245 = _1243;
                _1245.y = _928.y;
                float4 _1247 = _1245;
                _1247.z = _928.z;
                _1276 = _1247;
            }
            _1275 = _1276;
        }
        else
        {
            float2 _945 = _778 - (_726 * fma(3.1415927410125732421875, buffer.foldRadius, abs(_773)));
            float _947 = _945.x;
            bool _950 = _947 < (_693 + 9.9999997473787516355514526367188e-06);
            bool _956;
            if (_950)
            {
                _956 = _945.y < 1.000010013580322265625;
            }
            else
            {
                _956 = _950;
            }
            bool _962;
            if (_956)
            {
                _962 = _947 > 0.0;
            }
            else
            {
                _962 = _956;
            }
            bool _968;
            if (_962)
            {
                _968 = _945.y > 0.0;
            }
            else
            {
                _968 = _962;
            }
            float4 _1277;
            if (_968)
            {
                float2 _973 = _1202 * _696;
                float _1150 = _973.x;
                float _1157 = _973.y;
                float4 _979 = inputTex.sample(inputTexSmplr, _973) * (((step(0.0, _1150) * step(_1150, 1.0)) * step(0.0, _1157)) * step(_1157, 1.0));
                float2 _983 = _945 * _696;
                float _1167 = _983.x;
                float _1174 = _983.y;
                float4 _989 = inputTex.sample(inputTexSmplr, _983) * (((step(0.0, _1167) * step(_1167, 1.0)) * step(0.0, _1174)) * step(_1174, 1.0));
                float _999 = _989.w;
                float3 _1004 = _989.xyz + float3((smoothstep(0.0, 1.0, (buffer.foldRadius + _773) / buffer.foldRadius) * 0.300000011920928955078125) * _999);
                float4 _1262 = _1283;
                _1262.x = _1004.x;
                float4 _1264 = _1262;
                _1264.y = _1004.y;
                float4 _1266 = _1264;
                _1266.z = _1004.z;
                float3 _1019 = mix(_979.xyz, _1266.xyz, float3(_999));
                _1277 = float4(_1019, fast::max(_999, _979.w));
            }
            else
            {
                float2 _1033 = _1202 * _696;
                float _1184 = _1033.x;
                float _1191 = _1033.y;
                _1277 = inputTex.sample(inputTexSmplr, _1033) * (((step(0.0, _1184) * step(_1184, 1.0)) * step(0.0, _1191)) * step(_1191, 1.0));
            }
            _1275 = _1277;
        }
        _1274 = _1275;
    }
    out.gl_FragColor = _1274;
    return out;
}

