local data = {}

local ae_durations = {
    ["AE_Transform_93-trs"] = {{0.233333, 1},},
    ["LuaGaussianBlur_109-effect0"] = {{0.233333, 0.666667},},
    ["LumiDirectionBlur_109-effect1"] = {{0.233333, 0.666667},},
    ["Geometry_109-effect2"] = {{0.233333, 0.666667},},
    ["LumiLayerBlend_109-blend"] = {{0.233333, 0.666667},},
    ["AE_Transform_77-trs"] = {{0, 0.266667},},
    ["Geometry_107-effect0"] = {{0, 0.266667},},
    ["LumiDirectionBlur_107-effect1"] = {{0, 0.266667},},
    ["LumiLayerBlend_107-blend"] = {{0, 0.266667},},
    ["LumiLayerBlend_104-blend"] = {{0.233333, 0.666667},},
}
data.ae_durations = ae_durations

local ae_compDurations = {0.000000, 0.666667}
data.ae_compDurations = ae_compDurations

local ae_durationMode = 0 
data.ae_durationMode = ae_durationMode

local ae_disappearTime = 0.000000 
data.ae_disappearTime = ae_disappearTime

local ae_effectType = "transition" 
data.ae_effectType = ae_effectType

local ae_attribute = {
    ["AE_Transform_93-trs"] = {
        ["anchorPoint"] = Amaz.Vector3f(540, 540, 0),
        ["position"] = Amaz.Vector3f(640, 483, 0),
        ["scale"] = Amaz.Vector3f(100, 100, 100),
        ["orientation"] = Amaz.Vector3f(0, 0, 0),
        ["xRotation"] = 0,
        ["yRotation"] = 0,
        ["rotation"] = 0,
        ["opacity"] = 77,
        ["compositeSize"] = Amaz.Vector2f(1080, 1080),
        ["layerSize"] = Amaz.Vector2f(1080, 1080),
        ["mirrorEdge"] = true,
    },
    ["LuaGaussianBlur_109-effect0"] = {
        ["intensity"] = 20,
        ["steps"] = 2,
        ["horizontalStrength"] = 1,
        ["verticalStrength"] = 1,
        ["blurDirection"] = 0,
        ["borderType"] = 0,
        ["blurAlpha"] = true,
        ["inverseGammaCorrection"] = true,
    },
    ["LumiDirectionBlur_109-effect1"] = {
        ["angle"] = 55,
        ["intensity"] = 60,
        ["steps"] = 3,
        ["mirrorEdge"] = false,
        ["expandFlag"] = false,
    },
    ["Geometry_109-effect2"] = {
        ["rotation"] = -8,
        ["rotationAxis"] = 0,
    },
    ["LumiLayerBlend_109-blend"] = {
        ["blendMode"] = "Normal",
        ["layerType"] = "Adjustment",
    },
    ["AE_Transform_77-trs"] = {
        ["anchorPoint"] = Amaz.Vector3f(542, 540, 0),
        ["position"] = Amaz.Vector3f(540, 540, 0),
        ["scale"] = Amaz.Vector3f(100, 100, 100),
        ["orientation"] = Amaz.Vector3f(0, 0, 0),
        ["xRotation"] = 0,
        ["yRotation"] = 0,
        ["rotation"] = 0,
        ["opacity"] = 100,
        ["compositeSize"] = Amaz.Vector2f(1080, 1080),
        ["layerSize"] = Amaz.Vector2f(1084, 1080),
        ["mirrorEdge"] = true,
    },
    ["Geometry_107-effect0"] = {
        ["rotation"] = 0,
        ["rotationAxis"] = 0,
    },
    ["LumiDirectionBlur_107-effect1"] = {
        ["angle"] = 55,
        ["intensity"] = 60,
        ["steps"] = 3,
        ["mirrorEdge"] = false,
        ["expandFlag"] = false,
    },
    ["LumiLayerBlend_107-blend"] = {
        ["blendMode"] = "Normal",
        ["layerType"] = "Adjustment",
    },
    ["LumiLayerBlend_104-blend"] = {
        ["blendMode"] = "Normal",
        ["layerType"] = "Precomp",
    },
}
data.ae_attribute = ae_attribute

local ae_keyframes = {
    ["AE_Transform_93-trs#position#vector"] =
{
	{
        {0.046185, 0, 0, 1, }, 
		{0.233333, 0.633333, }, 
		{{640, 483, 0, }, {540, 540, 0, }, {640, 483, 0, }, {540, 540, 0, }, }, 
		{6413, }, 
		{0, }, 
	}, 
},
    ["AE_Transform_93-trs#opacity#number"] =
{
	{
		{0.166666667, 0.166666667, 0.833333333, 0.833333333, }, 
		{0.233333, 0.266667, }, 
		{{77, }, {100, }, }, 
		{6417, }, 
		{1, }, 
	}, 
},
    ["LuaGaussianBlur_109-effect0#intensity#number"] =
{
	{
		{0.13574286, 0, 0.228112443, 0.996418442, }, 
		{0.266667, 0.6, }, 
		{{10, }, {0, }, }, 
		{6417, }, 
		{0, }, 
	}, 
},
    ["LumiDirectionBlur_109-effect1#intensity#number"] =
{
	{
		{0.005879212, -0.000083679, 0.101775683, 1, }, 
		{0.266667, 0.6, }, 
		{{60, }, {0, }, }, 
		{6417, }, 
		{0, }, 
	}, 
},
    ["Geometry_109-effect2#rotation#number"] =
{
	{
		{0.33333333, 0, 0.66666667, 1, }, 
		{0.233333, 0.3, }, 
		{{-8, }, {0, }, }, 
		{6417, }, 
		{0, }, 
	}, 
},
    ["AE_Transform_77-trs#position#vector"] =
{
	{
		{0.333333, 0, 0.666667, 1, }, 
		{0.2, 0.266667, }, 
		{{540, 540, 0, }, {380, 620, 0, }, {540, 540, 0, }, {380, 620, 0, }, }, 
        {6413, }, 
		{0, }, 
	}, 
},
    ["Geometry_107-effect0#rotation#number"] =
{
	{
		{0.21285163, 0.004888776, 0, 1, }, 
		{0.2, 0.266667, }, 
		{{0, }, {-8, }, }, 
		{6417, }, 
		{0, }, 
	}, 
},
    ["LumiDirectionBlur_107-effect1#intensity#number"] =
{
	{
		{0.493414952, 0.001984838, 0.804217908, 0.675051321, }, 
		{0.133333, 0.233333, }, 
		{{0, }, {60, }, }, 
		{6417, }, 
		{0, }, 
	}, 
	{
		{0.999813507, 0.625600301, 0.999748024, 1.000000382, }, 
		{0.233333, 0.266667, }, 
		{{60, }, {60, }, }, 
		{6417, }, 
		{0, }, 
	}, 
},
    ["LumiDirectionBlur_107-effect1#steps#number"] =
{
	{
		{0.169477897, -0.00040587, 0, 0.997605174, }, 
		{0.133333, 0.266667, }, 
		{{0, }, {3, }, }, 
		{6417, }, 
		{0, }, 
	}, 
},
}
data.ae_keyframes = ae_keyframes

local ae_transitionInputIndex = {
    {"AE_Transform_93-trs", "InputTex", 1},
    {"AE_Transform_77-trs", "InputTex", 0},
}
data.ae_transitionInputIndex = ae_transitionInputIndex

local ae_sliderInfos = {
}
data.ae_sliderInfos = ae_sliderInfos


return data
