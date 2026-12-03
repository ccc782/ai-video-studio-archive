local data = {}

local ae_durations = {
    ["LumiLayer_15-trs"] = {
        ["nodeDuration"] = {{0.466667, 1},},
        ["texDuration"] = {
            ["InputTex"] = {{0.466667, 1},},
        },
    },
    ["LumiLayer_16-trs-blend"] = {
        ["nodeDuration"] = {{0, 1},},
        ["texDuration"] = {
            ["baseTex"] = {{0.466667, 1},},
            ["InputTex"] = {{0, 0.466667},},
        },
    },
    ["LumiOpticsCompensation_47-effect0"] = {
        ["nodeDuration"] = {{0, 3},},
        ["texDuration"] = {
            ["InputTex"] = {{0, 1},},
        },
    },
    ["LumiExposure_47-effect1"] = {
        ["nodeDuration"] = {{0, 3},},
        ["texDuration"] = {
            ["InputTex"] = {{0, 3},},
        },
    },
    ["TurbulenceDisplacement_47-effect2"] = {
        ["nodeDuration"] = {{0, 3},},
        ["texDuration"] = {
            ["InputTex"] = {{0, 3},},
        },
    },
    ["LumiDirectionalBlurs_47-effect3"] = {
        ["nodeDuration"] = {{0, 3},},
        ["texDuration"] = {
            ["InputTex"] = {{0, 3},},
        },
    },
    ["LumiLayer_47-blend"] = {
        ["nodeDuration"] = {{0, 3},},
        ["texDuration"] = {
            ["baseTex"] = {{0, 1},},
            ["InputTex"] = {{0, 3},},
        },
    },
}
data.ae_durations = ae_durations

local ae_compDurations = {0.000000, 1.000000}
data.ae_compDurations = ae_compDurations

local ae_effectType = "transition" 
data.ae_effectType = ae_effectType

local ae_attribute = {
    ["LumiLayer_15-trs"] = {
        ["hasBlend"] = false,
        ["hasMatte"] = false,
        ["hasTransform"] = true,
        ["layerType"] = "Precomp",
        ["anchorPoint"] = Amaz.Vector3f(540, 720, 0),
        ["position"] = Amaz.Vector3f(540, 820.002, 0),
        ["scale"] = Amaz.Vector3f(100, 100, 100),
        ["orientation"] = Amaz.Vector3f(0, 0, 0),
        ["xRotation"] = 0,
        ["yRotation"] = 0,
        ["rotation"] = 0,
        ["opacity"] = 100,
        ["active_cam_fovx"] = 39.6,
        ["compositeSize"] = Amaz.Vector2f(1080, 1440),
        ["layerSize"] = Amaz.Vector2f(1080, 1440),
        ["mirrorEdge"] = true,
    },
    ["LumiLayer_16-trs-blend"] = {
        ["hasBlend"] = true,
        ["hasMatte"] = false,
        ["hasTransform"] = true,
        ["layerType"] = "Precomp",
        ["anchorPoint"] = Amaz.Vector3f(540, 720, 0),
        ["position"] = Amaz.Vector3f(540, 720, 0),
        ["scale"] = Amaz.Vector3f(100, 100, 100),
        ["orientation"] = Amaz.Vector3f(0, 0, 0),
        ["xRotation"] = 0,
        ["yRotation"] = 0,
        ["rotation"] = 0,
        ["opacity"] = 100,
        ["active_cam_fovx"] = 39.6,
        ["compositeSize"] = Amaz.Vector2f(1080, 1440),
        ["layerSize"] = Amaz.Vector2f(1080, 1440),
        ["mirrorEdge"] = true,
        ["blendMode"] = "Normal",
    },
    ["LumiOpticsCompensation_47-effect0"] = {
        ["fov"] = 0,
        ["inverseLensDistortion"] = true,
        ["fovOrientation"] = 0,
        ["center"] = Amaz.Vector2f(0.5, 0.5),
        ["antiAliasing"] = true,
        ["fillBorders"] = false,
    },
    ["LumiExposure_47-effect1"] = {
        ["channelType"] = 0,
        ["exposure"] = 0,
        ["offset"] = 0,
        ["grayscaleCorrection"] = 1,
        ["redExposure"] = 0,
        ["redOffset"] = 0,
        ["redGrayscaleCorrection"] = 1,
        ["greenExposure"] = 0,
        ["greenOffset"] = 0,
        ["greenGrayscaleCorrection"] = 1,
        ["blueExposure"] = 0,
        ["blueOffset"] = 0,
        ["blueGrayscaleCorrection"] = 1,
        ["noUseLinearLight"] = false,
    },
    ["TurbulenceDisplacement_47-effect2"] = {
        ["size"] = 0,
        ["quantity"] = 4.27,
        ["complexity"] = 3.94,
        ["evolution"] = 0,
        ["cycle"] = 100,
        ["offset_x"] = 0,
        ["offset_y"] = 0,
        ["type"] = 0,
        ["fix_type"] = 1,
        ["picture_scale"] = 1,
        ["motion_tile_type"] = 0,
        ["qualityType"] = 3,
    },
    ["LumiDirectionalBlurs_47-effect3"] = {
        ["intensity"] = 0,
        ["angle"] = 0,
        ["directionNum"] = 1,
        ["exposure"] = 1,
        ["quality"] = 0.5,
        ["spaceDither"] = 0,
        ["borderType"] = 0,
        ["blendMode"] = 2,
    },
    ["LumiLayer_47-blend"] = {
        ["hasBlend"] = true,
        ["hasMatte"] = false,
        ["hasTransform"] = false,
        ["layerType"] = "Adjustment",
        ["blendMode"] = "Normal",
    },
}
data.ae_attribute = ae_attribute

local ae_keyframes = {
    ["LumiLayer_15-trs#position#vector"] =
{
	{
		{0.333333, 0, 0.666667, 1, }, 
		{0.466667, 0.566667, }, 
		{{540, 820.002005184, 0, }, {540, 661.237835902, 0, }, {540, 799.522337520426, 0, }, {540, 660.368874567772, 0, }, }, 
		{6413, }, 
		{0, }, 
	}, 
	{
		{0.333333, 0, 0.666667, 1, }, 
		{0.566667, 0.666667, }, 
		{{540, 661.237835902, 0, }, {540, 759.598333263, 0, }, {540, 661.822634834076, 0, }, {540, 759.26829671224, 0, }, }, 
		{6413, }, 
		{0, }, 
	}, 
	{
		{0.333333, 0, 0.666667, 1, }, 
		{0.666667, 0.8, }, 
		{{540, 759.598333263, 0, }, {540, 700.442629775, 0, }, {540, 759.966097378334, 0, }, {540, 699.38617368598, 0, }, }, 
		{6413, }, 
		{0, }, 
	}, 
	{
		{0.333333, 0, 0.666667, 1, }, 
		{0.8, 0.933333, }, 
		{{540, 700.442629775, 0, }, {540, 720, 0, }, {540, 701.414024671507, 0, }, {540, 718.675019025803, 0, }, }, 
		{6413, }, 
		{0, }, 
	}, 
},
    ["LumiLayer_16-trs-blend#position#vector"] =
{
	{
		{0.166667, 0.166667, 0.833333, 0.833333, }, 
		{0.333333, 0.466667, }, 
		{{540, 720, 0, }, {540, 620, 0, }, {540, 703.667161941528, 0, }, {540, 625.315760135651, 0, }, }, 
		{6413, }, 
		{1, }, 
	}, 
},
    ["LumiLayer_16-trs-blend#scale#vector"] =
{
	{
		{0.33333333,0.33333333,0.33333333, 0,0,0.33333333, 0.66666667,0.66666667,0.66666667, 1,1,0.66666667, }, 
		{0.233333, 0.466667, }, 
		{{100, 100, 100, }, {70, 70, 100, }, }, 
		{6414, }, 
		{0, }, 
	}, 
},
    ["LumiOpticsCompensation_47-effect0#fov#number"] =
{
	{
		{0.269951326, -0.001414909, 0.66666667, 1, }, 
		{0.233333, 0.466667, }, 
		{{0, }, {95, }, }, 
		{6417, }, 
		{0, }, 
	}, 
	{
		{0.33333333, 0, 0.582058026, 1.003891954, }, 
		{0.466667, 0.866667, }, 
		{{95, }, {0, }, }, 
		{6417, }, 
		{0, }, 
	}, 
},
    ["LumiExposure_47-effect1#exposure#number"] =
{
	{
		{0.33333333, 0, 0.66666667, 1, }, 
		{0.166667, 0.433333, }, 
		{{0, }, {-1.055556, }, }, 
		{6417, }, 
		{0, }, 
	}, 
	{
		{0.33333333, 0, 0.66666667, 1, }, 
		{0.433333, 0.466667, }, 
		{{-1.055556, }, {2.3, }, }, 
		{6417, }, 
		{0, }, 
	}, 
	{
		{0.33333333, 0, 0.66666667, 1, }, 
		{0.466667, 0.9, }, 
		{{2.3, }, {0, }, }, 
		{6417, }, 
		{0, }, 
	}, 
},
    ["TurbulenceDisplacement_47-effect2#size#number"] =
{
	{
		{0.33333333, 0, 0.482301502, 0.814915369, }, 
		{0.066667, 0.3, }, 
		{{0, }, {0.06, }, }, 
		{6417, }, 
		{0, }, 
	}, 
	{
		{0.276382642, -1.130696107, 0.78560361, -0.511923304, }, 
		{0.3, 0.666667, }, 
		{{0.06, }, {0.05, }, }, 
		{6417, }, 
		{0, }, 
	}, 
	{
		{0.191629631, 0.170847471, 0.338233454, 0.996140903, }, 
		{0.666667, 0.933333, }, 
		{{0.05, }, {0, }, }, 
		{6417, }, 
		{0, }, 
	}, 
},
    ["TurbulenceDisplacement_47-effect2#evolution#number"] =
{
	{
		{0.33333333, 0, 0.66666667, 1, }, 
		{0.066667, 0.933333, }, 
		{{0, }, {485, }, }, 
		{6417, }, 
		{0, }, 
	}, 
},
    ["LumiDirectionalBlurs_47-effect3#intensity#number"] =
{
	{
		{0.548922858, 0.038864616, 0.67566049, 1.010206629, }, 
		{0.2, 0.466667, }, 
		{{0, }, {260, }, }, 
		{6417, }, 
		{0, }, 
	}, 
	{
		{0.24863178, 0.010758255, 0.455982288, 0.957125463, }, 
		{0.466667, 0.833333, }, 
		{{260, }, {0, }, }, 
		{6417, }, 
		{0, }, 
	}, 
},
}
data.ae_keyframes = ae_keyframes

local ae_transitionInputIndex = {
    {"LumiLayer_15-trs", "InputTex", 1},
    {"LumiLayer_16-trs-blend", "InputTex", 0},
}
data.ae_transitionInputIndex = ae_transitionInputIndex

local ae_sliderInfos = {
}
data.ae_sliderInfos = ae_sliderInfos

local ae_fadeinInfos = {
    time = 0,
    infos = {
    }
}
data.ae_fadeinInfos = ae_fadeinInfos

local ae_fadeoutInfos = {
    time = 0,
    infos = {
    }
}
data.ae_fadeoutInfos = ae_fadeoutInfos

local ae_animationInfos = {
    animationMode = 0,
    speedInfo = {1, 0, 1, },
}
data.ae_animationInfos = ae_animationInfos


return data
