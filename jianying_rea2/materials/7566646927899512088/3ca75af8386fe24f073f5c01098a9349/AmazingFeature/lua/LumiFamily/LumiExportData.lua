local data = {}

local ae_compDurations = {0, 2.96}
data.ae_compDurations = ae_compDurations

local ae_effectType = 'effect'
data.ae_effectType = ae_effectType

local ae_transitionInputIndex = {
    {'LumiMatting_70-effect0', 'InputTex', 0},
    {'LumiAnimSeqFace_67-effect0', 'InputTex', 0},
    {'LumiLayer_67-blend', 'baseTex', 0},
}
data.ae_transitionInputIndex = ae_transitionInputIndex

local ae_durations = {
    ['LumiMatting_70-effect0'] = {
        ['nodeDuration'] = {{0, 3}, },
        ['texDuration'] = {
            ['InputTex'] = {{0, 3}, },
        },
    },
    ['LumiAnimSeqFace_67-effect0'] = {
        ['nodeDuration'] = {{0, 3}, },
        ['texDuration'] = {
            ['InputTex'] = {{0, 3}, },
            ['seqTex'] = {{0, 3}, },
        },
    },
    ['LumiLayer_67-blend'] = {
        ['nodeDuration'] = {{0, 3}, },
        ['texDuration'] = {
            ['InputTex'] = {{0, 3}, },
            ['baseTex'] = {{0, 3}, },
        },
    },
    ['LumiLayer_70-blend'] = {
        ['nodeDuration'] = {{0, 3}, },
        ['texDuration'] = {
            ['InputTex'] = {{0, 3}, },
            ['baseTex'] = {{0, 3}, },
        },
    },
}
data.ae_durations = ae_durations

local ae_attribute = {
    ['LumiMatting_70-effect0'] = {
        ['outputType'] = 1,
        ['maskColor'] = Amaz.Color(1, 1, 1, 1),
        ['maskAlpha'] = true,
        ['maskThreshold'] = 0.5,
        ['maskFeather'] = 0.5,
        ['coreWidth'] = 2,
        ['startY'] = 0,
        ['endY'] = 1,
        ['lineType'] = 1,
        ['dilateWidth'] = 0,
        ['featherStart'] = 0,
        ['featherEnd'] = 0,
        ['AEDesignSize'] = Amaz.Vector2f(512, 512),
    },
    ['LumiAnimSeqFace_67-effect0'] = {
        ['animSeqType'] = 0,
        ['enableVideoAlphaBlend'] = true,
        ['pivot'] = Amaz.Vector2f(0.5, 0.5),
        ['position'] = Amaz.Vector2f(0.5, 0.84375),
        ['rotation'] = 0,
        ['scale'] = 10,
        ['opacity'] = 1,
        ['speed'] = 1,
        ['entityRotateType'] = 2,
        ['maxFaceNum'] = 1,
        ['playMode'] = 1,
        ['compScaleX'] = 1,
        ['compScaleY'] = 1,
        ['AEDesignSize'] = Amaz.Vector2f(512, 512),
    },
    ['LumiLayer_67-blend'] = {
        ['hasBlend'] = true,
        ['hasMatte'] = false,
        ['hasTransform'] = false,
        ['layerType'] = 'Precomp',
        ['blendMode'] = 0,
    },
    ['LumiLayer_70-blend'] = {
        ['hasBlend'] = true,
        ['hasMatte'] = false,
        ['hasTransform'] = false,
        ['layerType'] = 'Precomp',
        ['blendMode'] = 0,
    },
}
data.ae_attribute = ae_attribute

local ae_keyframes = {
    ['LumiAnimSeqFace_67-effect0#seqTime#number'] =
{
	{
		{0.166666667, 0.166666667, 0.833333333, 0.833333333, }, 
		{0, 3, }, 
		{{0, }, {3, }, }, 
		{6417, }, 
		{1, }, 
	}, 
},
}
data.ae_keyframes = ae_keyframes

local ae_reverseKeyframes = false
data.ae_reverseKeyframes = ae_reverseKeyframes

local ae_sliderInfos = {
    ['effects_adjust_size'] = {
        {'LumiAnimSeqFace_67-effect0', 'scale', 'number', {true, }, 1, 2, 0, 1, {0, }, {0, }, },
    },
    ['effects_adjust_horizontal_shift'] = {
        {'LumiAnimSeqFace_67-effect0', 'position', 'vector', {true, false, }, 1, 2, 0, 1, {0, 1, }, {0, 1, }, },
    },
    ['effects_adjust_vertical_shift'] = {
        {'LumiAnimSeqFace_67-effect0', 'position', 'vector', {false, true, }, 1, 2, 0, 1, {0, 1, }, {0, 1, }, },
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
    speedInfo = {1, 0, 1, },
}
data.ae_animationInfos = ae_animationInfos

return data
