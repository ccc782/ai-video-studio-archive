local data = {}

local ae_durations = {
    ["LumiBlit_47-effect0"] = {{0.733333, 17.5333},},
    ["AE_Transform_47-trs"] = {{0.733333, 17.5333},},
    ["LumiBlit_32-effect0"] = {{0, 0.733333},},
    ["AE_Transform_32-trs"] = {{0, 0.733333},},
    ["LumiLayerBlend_32-blend"] = {{0, 0.733333},},
    ["Gaussian_Blur_Root_81-effect0"] = {{0, 17.5333},},
    ["LightRays_81-effect1"] = {{0, 17.5333},},
    ["LightRays_81-effect2"] = {{0, 17.5333},},
    ["AE_Transform_81-trs"] = {{0, 17.5333},},
    ["LumiLayerBlend_81-blend"] = {{0, 17.5333},},
    ["LumiBlit_52-effect0"] = {{0, 17.5333},},
    ["LumiBlit_52-effect1"] = {{0, 17.5333},},
    ["LumiLayerBlend_52-blend"] = {{0, 17.5333},},
    ["AE_Transform_63-trs"] = {{0.5, 0.966667},},
    ["LumiLayerBlend_63-blend"] = {{0.5, 0.966667},},
    ["Radial_Blur_Root"] = {{0.366667, 0.966667},},
    ["LumiLayerBlend_59-blend"] = {{0.366667, 0.966667},},
    ["LumiBlit_69-effect0"] = {{0.566667, 0.966667},},
    ["LumiLayerBlend_69-blend"] = {{0.566667, 0.966667},},
    ["S_Glow_533-effect0"] = {{0, 17.5333},},
    ["LumiLayerBlend_533-blend"] = {{0, 17.5333},},
}
data.ae_durations = ae_durations

local ae_compDurations = {0.266667, 1.600000}
data.ae_compDurations = ae_compDurations

local ae_durationMode = 2 
data.ae_durationMode = ae_durationMode

local ae_disappearTime = 0.000000 
data.ae_disappearTime = ae_disappearTime

local ae_attribute = {
    ["AE_Transform_47-trs"] = {
        ["anchorPoint"] = Amaz.Vector3f(540, 540, 0),
        ["position"] = Amaz.Vector3f(60, 60, 0),
        ["scale"] = Amaz.Vector3f(100, 100, 100),
        ["orientation"] = Amaz.Vector3f(0, 0, 0),
        ["xRotation"] = 0,
        ["yRotation"] = 0,
        ["rotation"] = 0,
        ["opacity"] = 100,
        ["p0_anchorPoint"] = Amaz.Vector3f(60, 60, 0),
        ["p0_position"] = Amaz.Vector3f(540, 540, 0),
        ["p0_scale"] = Amaz.Vector3f(100, 100, 100),
        ["p0_orientation"] = Amaz.Vector3f(0, 0, 0),
        ["p0_xRotation"] = 0,
        ["p0_yRotation"] = 0,
        ["p0_rotation"] = 0,
        ["p0_opacity"] = 100,
        ["compositeSize"] = Amaz.Vector2f(1080, 1080),
    },
    ["AE_Transform_32-trs"] = {
        ["anchorPoint"] = Amaz.Vector3f(540, 540, 0),
        ["position"] = Amaz.Vector3f(60, 60, 0),
        ["scale"] = Amaz.Vector3f(100, 100, 100),
        ["orientation"] = Amaz.Vector3f(0, 0, 0),
        ["xRotation"] = 0,
        ["yRotation"] = 0,
        ["rotation"] = 0,
        ["opacity"] = 100,
        ["p0_anchorPoint"] = Amaz.Vector3f(60, 60, 0),
        ["p0_position"] = Amaz.Vector3f(540, 540, 0),
        ["p0_scale"] = Amaz.Vector3f(100, 100, 100),
        ["p0_orientation"] = Amaz.Vector3f(0, 0, 0),
        ["p0_xRotation"] = 0,
        ["p0_yRotation"] = 0,
        ["p0_rotation"] = 0,
        ["p0_opacity"] = 100,
        ["compositeSize"] = Amaz.Vector2f(1080, 1080),
    },
    ["LumiLayerBlend_32-blend"] = {
        ["blendMode"] = "Normal",
        ["useSourceAlpha"] = false,
        ["sourceOpacity"] = 100,
    },
    ["Gaussian_Blur_Root_81-effect0"] = {
        ["type"] = 0,
        ["intensity"] = 0,
        ["steps"] = 1,
        ["expandFlag"] = false,
    },
    ["LightRays_81-effect1"] = {
        ["light_intensity"] = 0,
        ["light_color"] = Amaz.Color(0.998431, 0.578502, 0.19812, 1),
        ["light_coordinate"] = Amaz.Vector2f(0.5, 0.5),
        ["light_radius"] = 353,
        ["light_warpSoftness"] = 43,
        ["light_colorSource"] = false,
        ["light_enhance"] = true,
        ["light_transferMode"] = 1,
    },
    ["LightRays_81-effect2"] = {
        ["light_intensity"] = 0,
        ["light_color"] = Amaz.Color(0.998431, 0.608632, 0.19812, 1),
        ["light_coordinate"] = Amaz.Vector2f(0.5, 0.5),
        ["light_radius"] = 30,
        ["light_warpSoftness"] = 64,
        ["light_colorSource"] = true,
        ["light_enhance"] = true,
        ["light_transferMode"] = 1,
    },
    ["AE_Transform_81-trs"] = {
        ["anchorPoint"] = Amaz.Vector3f(540, 540, 0),
        ["position"] = Amaz.Vector3f(540, 540, 0),
        ["scale"] = Amaz.Vector3f(100, 100, 100),
        ["orientation"] = Amaz.Vector3f(0, 0, 0),
        ["xRotation"] = 0,
        ["yRotation"] = 0,
        ["rotation"] = 0,
        ["opacity"] = 100,
        ["compositeSize"] = Amaz.Vector2f(1080, 1080),
    },
    ["LumiLayerBlend_81-blend"] = {
        ["blendMode"] = "Normal",
        ["useSourceAlpha"] = true,
        ["sourceOpacity"] = 100,
    },
    ["LumiBlit_52-effect1"] = {
        ["u_Strength"] = 0,
    },
    ["LumiLayerBlend_52-blend"] = {
        ["blendMode"] = "Normal",
        ["useSourceAlpha"] = true,
        ["sourceOpacity"] = 100,
    },
    ["AE_Transform_63-trs"] = {
        ["anchorPoint"] = Amaz.Vector3f(540, 540, 0),
        ["position"] = Amaz.Vector3f(540, 540, 0),
        ["scale"] = Amaz.Vector3f(100, 100, 100),
        ["orientation"] = Amaz.Vector3f(0, 0, 0),
        ["xRotation"] = 0,
        ["yRotation"] = 0,
        ["rotation"] = 0,
        ["opacity"] = 0,
        ["compositeSize"] = Amaz.Vector2f(1080, 1080),
    },
    ["LumiLayerBlend_63-blend"] = {
        ["blendMode"] = "Add",
        ["useSourceAlpha"] = false,
        ["sourceOpacity"] = 0,
    },
    ["Radial_Blur_Root"] = {
        ["Amount"] = 0,
        ["Center"] = Amaz.Vector2f(0.5, 0.5),
        ["Type"] = 1,
        ["Quality"] = 20,
    },
    ["LumiLayerBlend_59-blend"] = {
        ["blendMode"] = "Normal",
        ["useSourceAlpha"] = true,
        ["sourceOpacity"] = 100,
    },
    ["LumiBlit_69-effect0"] = {
        ["u_Twist"] = 0,
    },
    ["LumiLayerBlend_69-blend"] = {
        ["blendMode"] = "Normal",
        ["useSourceAlpha"] = true,
        ["sourceOpacity"] = 100,
    },
    ["S_Glow_533-effect0"] = {
        ["brightness"] = 0,
        ["glowColor"] = Amaz.Color(1, 0.806305, 0.308235, 1),
        ["threshold"] = 0.74,
        ["thresholdAddColor"] = Amaz.Color(0, 0, 0, 1),
        ["glowWidth"] = 0.1,
        ["widthX"] = 1,
        ["widthY"] = 1,
        ["widthRed"] = 1,
        ["widthGreen"] = 1.2,
        ["widthBlue"] = 1.4,
        ["show"] = 0,
        ["combine"] = 0,
        ["edgeMode"] = 1,
        ["glowFromAlpha"] = 0,
        ["glowUnderSource"] = 0,
        ["sourceOpacity"] = 1,
        ["quality"] = 0.2,
    },
    ["LumiLayerBlend_533-blend"] = {
        ["blendMode"] = "Normal",
        ["useSourceAlpha"] = true,
        ["sourceOpacity"] = 100,
    },
}
data.ae_attribute = ae_attribute

local ae_keyframes = {
    ["AE_Transform_47-trs#p0_scale#vector"] =
{
	{
		{0.966329781,0.966329781,0.33333333, 0.000556616,0.000556616,0.33333333, 0.986931855,0.986931855,0.66666667, 0.969547648,0.969547648,0.66666667, }, 
		{0.266667, 0.733333, }, 
		{{100, 100, 100, }, {118, 118, 100, }, }, 
		{6414, }, 
		{0, }, 
	}, 
	{
		{0.001026582,0.001026582,0.33333333, -0.003759197,-0.003759197,0.33333333, 0.000030198,0.000030198,0.666666669, 0.987251651,0.987251651,0.666666669, }, 
		{0.733333, 1.466667, }, 
		{{118, 118, 100, }, {100, 100, 100, }, }, 
		{6414, }, 
		{0, }, 
	}, 
},
    ["AE_Transform_32-trs#p0_scale#vector"] =
{
	{
		{0.966329781,0.966329781,0.33333333, 0.000556616,0.000556616,0.33333333, 0.986931855,0.986931855,0.66666667, 0.969547648,0.969547648,0.66666667, }, 
		{0.266667, 0.733333, }, 
		{{100, 100, 100, }, {118, 118, 100, }, }, 
		{6414, }, 
		{0, }, 
	}, 
	{
		{0.001026582,0.001026582,0.33333333, -0.003759197,-0.003759197,0.33333333, 0.000030198,0.000030198,0.666666669, 0.987251651,0.987251651,0.666666669, }, 
		{0.733333, 1.466667, }, 
		{{118, 118, 100, }, {100, 100, 100, }, }, 
		{6414, }, 
		{0, }, 
	}, 
},
    ["Gaussian_Blur_Root_81-effect0#intensity#number"] =
{
	{
		{0.542319163, -0.003703262, 0.70040182, 0.902388499, }, 
		{0.266667, 0.566667, }, 
		{{0, }, {10, }, }, 
		{6417, }, 
		{0, }, 
	}, 
	{
		{0.317193928, -0.13779245, 0.833333333, 1, }, 
		{0.566667, 0.966667, }, 
		{{10, }, {0, }, }, 
		{6417, }, 
		{0, }, 
	}, 
},
    ["LightRays_81-effect1#light_intensity#number"] =
{
	{
		{0.7604616, -0.053732919, 0.666666665, 0.998927895, }, 
		{0.266667, 0.566667, }, 
		{{0, }, {1.3, }, }, 
		{6417, }, 
		{0, }, 
	}, 
	{
		{0.195659578, -0.004371321, 0.522273268, 1, }, 
		{0.566667, 0.966667, }, 
		{{1.3, }, {0, }, }, 
		{6417, }, 
		{0, }, 
	}, 
},
    ["LightRays_81-effect2#light_intensity#number"] =
{
	{
		{1, -0.301158445, 0.666666665, 1.771428574, }, 
		{0.266667, 0.566667, }, 
		{{0, }, {2.392578, }, }, 
		{6417, }, 
		{0, }, 
	}, 
},
    ["LightRays_81-effect2#light_radius#number"] =
{
	{
		{0.33333333, 0, 0.66666667, 1, }, 
		{0.566667, 0.966667, }, 
		{{30, }, {0, }, }, 
		{6417, }, 
		{0, }, 
	}, 
},
    ["LightRays_81-effect2#light_warpSoftness#number"] =
{
	{
		{0.166666667, 0.166666667, 0.833333333, 0.833333333, }, 
		{0.266667, 0.566667, }, 
		{{64, }, {4, }, }, 
		{6417, }, 
		{1, }, 
	}, 
},
--     ["AE_Transform_81-trs#opacity#number"] =
-- {
-- 	{
-- 		{0.025551236, 0, 0, 1.003735848, }, 
-- 		{0.566667, 0.966667, }, 
-- 		{{100, }, {0, }, }, 
-- 		{6417, }, 
-- 		{0, }, 
-- 	}, 
-- },
    ["LumiLayerBlend_81-blend#sourceOpacity#number"] =
{
	{
		{0.025551236, 0, 0, 1.003735848, }, 
		{0.566667, 0.966667, }, 
		{{100, }, {0, }, }, 
		{6417, }, 
		{0, }, 
	}, 
},
    ["LumiBlit_52-effect1#u_Strength#number"] =
{
	{
		{0.33333333, 0, 0.666666666, 1.186043452, }, 
		{0.5, 0.633333, }, 
		{{0, }, {141.599985, }, }, 
		{6417, }, 
		{0, }, 
	}, 
	{
		{0.333333334, -0.907825287, 0.666666667, 1.722909801, }, 
		{0.633333, 0.733333, }, 
		{{141.599985, }, {163.363878, }, }, 
		{6417, }, 
		{0, }, 
	}, 
	{
		{0.333333335, 0.417336878, 0.666666669, 1, }, 
		{0.733333, 1.166667, }, 
		{{163.363878, }, {0, }, }, 
		{6417, }, 
		{0, }, 
	}, 
},
    ["AE_Transform_63-trs#opacity#number"] =
{
	{
		{0.166666667, 0.166666667, 0.833333333, 0.833333333, }, 
		{0.5, 0.566667, }, 
		{{0, }, {20, }, }, 
		{6417, }, 
		{1, }, 
	}, 
	{
		{0.166666667, 0.166666667, 0.833333333, 0.833333333, }, 
		{0.566667, 0.6, }, 
		{{20, }, {15, }, }, 
		{6417, }, 
		{1, }, 
	}, 
	{
		{0.166666667, 0.166666667, 0.833333333, 0.833333333, }, 
		{0.6, 0.633333, }, 
		{{15, }, {30, }, }, 
		{6417, }, 
		{1, }, 
	}, 
	{
		{0.166666667, 0.166666667, 0.833333333, 0.833333333, }, 
		{0.633333, 0.666667, }, 
		{{30, }, {10, }, }, 
		{6417, }, 
		{1, }, 
	}, 
	{
		{0.184986044, 0.032348298, 0.575291107, 0.913699324, }, 
		{0.666667, 0.7, }, 
		{{10, }, {35.73357, }, }, 
		{6417, }, 
		{0, }, 
	}, 
	{
		{0.340590089, 0.192195158, 0.703305424, 1, }, 
		{0.7, 0.733333, }, 
		{{35.73357, }, {45, }, }, 
		{6417, }, 
		{0, }, 
	}, 
	{
		{0.023332553, 0.000001704, 0.833333333, 1, }, 
		{0.733333, 0.966667, }, 
		{{45, }, {0, }, }, 
		{6417, }, 
		{0, }, 
	}, 
},
    ["Radial_Blur_Root#Amount#number"] =
{
	{
		{0.166666667, 0.166666667, 0.66666667, 1, }, 
		{0.366667, 0.733333, }, 
		{{0, }, {30, }, }, 
		{6417, }, 
		{0, }, 
	}, 
	{
		{0.028806445, 0.000097425, 0.123456958, 1.00279999, }, 
		{0.733333, 0.966667, }, 
		{{30, }, {0, }, }, 
		{6417, }, 
		{0, }, 
	}, 
},
    ["LumiBlit_69-effect0#u_Twist#number"] =
{
	{
		{0.33333333, 0, 0.66666667, 1, }, 
		{0.566667, 0.633333, }, 
		{{0, }, {-1, }, }, 
		{6417, }, 
		{0, }, 
	}, 
	{
		{0.091715928, 0.000477992, 0.061934107, 0.772311258, }, 
		{0.633333, 0.733333, }, 
		{{-1, }, {0.3, }, }, 
		{6417, }, 
		{0, }, 
	}, 
	{
		{0.20493598, -0.502950574, 0.517655775, 1.011292403, }, 
		{0.733333, 0.966667, }, 
		{{0.3, }, {0, }, }, 
		{6417, }, 
		{0, }, 
	}, 
},
    ["S_Glow_533-effect0#brightness#number"] =
{
	{
		{0.33333333, 0, 0.66666667, 1, }, 
		{0.5, 0.666667, }, 
		{{0, }, {1, }, }, 
		{6417, }, 
		{0, }, 
	}, 
	{
		{0.33333333, 0, 0.66666667, 1, }, 
		{0.666667, 1.166667, }, 
		{{1, }, {0, }, }, 
		{6417, }, 
		{0, }, 
	}, 
},
}
data.ae_keyframes = ae_keyframes

local ae_sliderInfos = {
}
data.ae_sliderInfos = ae_sliderInfos


return data
