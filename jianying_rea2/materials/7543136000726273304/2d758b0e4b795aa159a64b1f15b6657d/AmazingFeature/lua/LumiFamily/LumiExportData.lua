local data = {}

local ae_compDurations = {0, 3.04}
data.ae_compDurations = ae_compDurations

local ae_effectType = 'effect'
data.ae_effectType = ae_effectType

local ae_transitionInputIndex = {
    {'LumiTurbulenceDisplacement_101-effect0', 'InputTex', 0},
    {'LumiLayer_101-blend', 'baseTex', 0},
}
data.ae_transitionInputIndex = ae_transitionInputIndex

local ae_durations = {
    ['LumiTurbulenceDisplacement_101-effect0'] = {
        ['nodeDuration'] = {{0, 5}, },
        ['texDuration'] = {
            ['InputTex'] = {{0, 5}, },
        },
    },
    ['LumiRadialBlur_101-effect1'] = {
        ['nodeDuration'] = {{0, 5}, },
        ['texDuration'] = {
            ['InputTex'] = {{0, 5}, },
        },
    },
    ['LumiLayer_101-blend'] = {
        ['nodeDuration'] = {{0, 5}, },
        ['texDuration'] = {
            ['InputTex'] = {{0, 5}, },
            ['baseTex'] = {{0, 5}, },
        },
    },
}
data.ae_durations = ae_durations

local ae_attribute = {
    ['LumiTurbulenceDisplacement_101-effect0'] = {
        ['size'] = 0.02342526485884,
        ['quantity'] = 9.10609184777769,
        ['complexity'] = 5,
        ['evolution'] = 0,
        ['cycle'] = 100,
        ['offset_x'] = 0,
        ['offset_y'] = 0,
        ['type'] = 0,
        ['fix_type'] = 1,
        ['picture_scale'] = 1,
        ['motion_tile_type'] = 0,
        ['qualityType'] = 3,
        ['AEDesignSize'] = Amaz.Vector2f(1280, 1280),
    },
    ['LumiRadialBlur_101-effect1'] = {
        ['blurType'] = 1,
        ['amount'] = 2.81103176674605,
        ['quality'] = 0.2,
        ['center'] = Amaz.Vector2f(0.5, 0.5),
        ['weightDecay'] = 0.965,
        ['dither'] = 1,
        ['blurAlpha'] = true,
        ['inverseGammaCorrection'] = false,
        ['borderType'] = 0,
        ['AEDesignSize'] = Amaz.Vector2f(1280, 1280),
    },
    ['LumiLayer_101-blend'] = {
        ['hasBlend'] = true,
        ['hasMatte'] = false,
        ['hasTransform'] = false,
        ['layerType'] = 'Adjustment',
        ['blendMode'] = 0,
    },
}
data.ae_attribute = ae_attribute

local ae_keyframes = {
    ['LumiTurbulenceDisplacement_101-effect0#size#number'] =
{
	{
		{0.0001, 0, 0, 1.000000004, }, 
		{0, 3, }, 
		{{0.25, }, {0, }, }, 
		{6417, }, 
		{0, }, 
	}, 
},
    ['LumiTurbulenceDisplacement_101-effect0#quantity#number'] =
{
	{
		{0.0001, 0, 0, 0.999999991, }, 
		{0, 3, }, 
		{{0.46, }, {10, }, }, 
		{6417, }, 
		{0, }, 
	}, 
},
    ['LumiRadialBlur_101-effect1#amount#number'] =
{
	{
		{0.0001, 0, 0, 1.000000005, }, 
		{0, 3, }, 
		{{30, }, {0, }, }, 
		{6417, }, 
		{0, }, 
	}, 
},
}
data.ae_keyframes = ae_keyframes

local ae_reverseKeyframes = false
data.ae_reverseKeyframes = ae_reverseKeyframes

local ae_sliderInfos = {
    ['effects_adjust_distortion'] = {
        {'LumiTurbulenceDisplacement_101-effect0', 'size', 'number', {true, }, 1, 2, 0, 1, {0, }, {0, }, },
        {'LumiTurbulenceDisplacement_101-effect0', 'quantity', 'number', {true, }, 1, 2, 0, 1, {0, }, {0, }, },
    },
    ['effects_adjust_blur'] = {
        {'LumiRadialBlur_101-effect1', 'amount', 'number', {true, }, 1, 2, 0, 1, {0, }, {0, }, },
    },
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
    animationMode = 1,
    loopStart = 0,
    speedInfo = {1, 0.5, 2, },
}
data.ae_animationInfos = ae_animationInfos

return data
