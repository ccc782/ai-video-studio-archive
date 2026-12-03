local data = {}

local ae_compDurations = {0, 3}
data.ae_compDurations = ae_compDurations

local ae_effectType = 'effect'
data.ae_effectType = ae_effectType

local ae_transitionInputIndex = {
    {'LumiUsmSharpen_46-effect0', 'InputTex', 0},
    {'LumiLayer_46-blend', 'baseTex', 0},
    {'LumiGaussianBlur_48-effect0', 'InputTex', 0},
}
data.ae_transitionInputIndex = ae_transitionInputIndex

local ae_durations = {
    ['LumiUsmSharpen_46-effect0'] = {
        ['nodeDuration'] = {{0, 5}, },
        ['texDuration'] = {
            ['InputTex'] = {{0, 5}, },
        },
    },
    ['LumiLayer_46-blend'] = {
        ['nodeDuration'] = {{0, 5}, },
        ['texDuration'] = {
            ['InputTex'] = {{0, 5}, },
            ['baseTex'] = {{0, 5}, },
        },
    },
    ['LumiStrongSharpen_44-effect0'] = {
        ['nodeDuration'] = {{0, 5}, },
        ['texDuration'] = {
            ['InputTex'] = {{0, 5}, },
        },
    },
    ['LumiLayer_44-blend'] = {
        ['nodeDuration'] = {{0, 5}, },
        ['texDuration'] = {
            ['InputTex'] = {{0, 5}, },
            ['baseTex'] = {{0, 5}, },
        },
    },
    ['LumiAdjust_42-effect0'] = {
        ['nodeDuration'] = {{0, 5}, },
        ['texDuration'] = {
            ['InputTex'] = {{0, 5}, },
        },
    },
    ['LumiLayer_42-trs-blend'] = {
        ['nodeDuration'] = {{0, 5}, },
        ['texDuration'] = {
            ['InputTex'] = {{0, 5}, },
            ['baseTex'] = {{0, 5}, },
        },
    },
    ['LumiGaussianBlur_48-effect0'] = {
        ['nodeDuration'] = {{0, 5}, },
        ['texDuration'] = {
            ['InputTex'] = {{0, 5}, },
        },
    },
    ['LumiLinearWipe_48-effect1'] = {
        ['nodeDuration'] = {{0, 5}, },
        ['texDuration'] = {
            ['InputTex'] = {{0, 5}, },
        },
    },
    ['LumiDropShadow_48-effect2'] = {
        ['nodeDuration'] = {{0, 5}, },
        ['texDuration'] = {
            ['InputTex'] = {{0, 5}, },
        },
    },
    ['LumiLayer_48-blend'] = {
        ['nodeDuration'] = {{0, 5}, },
        ['texDuration'] = {
            ['InputTex'] = {{0, 5}, },
            ['baseTex'] = {{0, 5}, },
        },
    },
}
data.ae_durations = ae_durations

local ae_attribute = {
    ['LumiUsmSharpen_46-effect0'] = {
        ['radius'] = 20,
        ['sharpenIntensity'] = 0.5,
        ['threshold'] = 0.1,
        ['AEDesignSize'] = Amaz.Vector2f(1280, 1280),
    },
    ['LumiLayer_46-blend'] = {
        ['hasBlend'] = true,
        ['hasMatte'] = false,
        ['hasTransform'] = false,
        ['layerType'] = 'Adjustment',
        ['blendMode'] = 0,
    },
    ['LumiStrongSharpen_44-effect0'] = {
        ['strength'] = 0.05,
        ['range'] = 0.1,
        ['quality'] = 1,
        ['AEDesignSize'] = Amaz.Vector2f(1280, 1280),
    },
    ['LumiLayer_44-blend'] = {
        ['hasBlend'] = true,
        ['hasMatte'] = false,
        ['hasTransform'] = false,
        ['layerType'] = 'Adjustment',
        ['blendMode'] = 0,
    },
    ['LumiAdjust_42-effect0'] = {
        ['brilliance'] = 0.1,
        ['brightness'] = 0.1,
        ['contrast'] = 0.15,
        ['exposure'] = 0,
        ['fade'] = 0,
        ['highlight'] = 0.05,
        ['lightSensation'] = 0,
        ['saturation'] = 0,
        ['shadow'] = -0.15,
        ['temperature'] = -0.05,
        ['tone'] = 0,
        ['vibrance'] = 0.05,
        ['AEDesignSize'] = Amaz.Vector2f(1280, 1280),
    },
    ['LumiLayer_42-trs-blend'] = {
        ['hasBlend'] = true,
        ['hasMatte'] = false,
        ['hasTransform'] = true,
        ['layerType'] = 'Adjustment',
        ['anchorPoint'] = Amaz.Vector3f(640, 640, 0),
        ['position'] = Amaz.Vector3f(640, 640, 0),
        ['scale'] = Amaz.Vector3f(100, 100, 100),
        ['orientation'] = Amaz.Vector3f(0, 0, 0),
        ['xRotation'] = 0,
        ['yRotation'] = 0,
        ['rotation'] = 0,
        ['opacity'] = 100,
        ['active_cam_fovx'] = 39.6,
        ['compositeSize'] = Amaz.Vector2f(1280, 1280),
        ['layerSize'] = Amaz.Vector2f(1280, 1280),
        ['mirrorEdge'] = false,
        ['blendMode'] = 0,
    },
    ['LumiGaussianBlur_48-effect0'] = {
        ['blurIntensity'] = 2,
        ['quality'] = 0.5,
        ['spaceDither'] = 0,
        ['horizontalStrength'] = 1,
        ['verticalStrength'] = 1,
        ['blurDirection'] = 0,
        ['borderType'] = 0,
        ['blurAlpha'] = true,
        ['inverseGammaCorrection'] = true,
        ['AEDesignSize'] = Amaz.Vector2f(1280, 1280),
    },
    ['LumiLinearWipe_48-effect1'] = {
        ['progress'] = 0.50161981699616,
        ['rotation'] = 90,
        ['feather'] = 0,
        ['AEDesignSize'] = Amaz.Vector2f(1280, 1280),
    },
    ['LumiDropShadow_48-effect2'] = {
        ['shadowColor'] = Amaz.Color(0, 0, 0, 1),
        ['shadowOpacity'] = 1,
        ['shadowAngle'] = 135,
        ['shadowDistance'] = 0,
        ['width'] = 45,
        ['onlyShadow'] = false,
        ['AEDesignSize'] = Amaz.Vector2f(1280, 1280),
    },
    ['LumiLayer_48-blend'] = {
        ['hasBlend'] = true,
        ['hasMatte'] = false,
        ['hasTransform'] = false,
        ['layerType'] = 'Precomp',
        ['blendMode'] = 0,
    },
}
data.ae_attribute = ae_attribute

local ae_keyframes = {
    ['LumiLinearWipe_48-effect1#progress#number'] =
{
	{
		{0.22, 0.850014, 0.79, 0.190009, }, 
		{0, 1.5, }, 
		{{0, }, {1, }, }, 
		{6417, }, 
		{0, }, 
	}, 
},
}
data.ae_keyframes = ae_keyframes

local ae_reverseKeyframes = false
data.ae_reverseKeyframes = ae_reverseKeyframes

local ae_sliderInfos = {
    ['effects_adjust_range'] = {
        {'LumiUsmSharpen_46-effect0', 'radius', 'number', {true, }, 1, 5, 0, 2, {0, }, {0, }, },
    },
    ['effects_adjust_noise'] = {
        {'LumiStrongSharpen_44-effect0', 'strength', 'number', {true, }, 1, 5, 0, 1, {0, }, {0, }, },
    },
    ['effects_adjust_intensity'] = {
        {'LumiUsmSharpen_46-effect0', 'sharpenIntensity', 'number', {true, }, 1, 2, 0, 0.6, {0, }, {0, }, },
    },
    ['effects_adjust_blur'] = {
        {'LumiGaussianBlur_48-effect0', 'blurIntensity', 'number', {true, }, 1, 10, 0, 1, {0, }, {0, }, },
    },
    ['effects_adjust_filter'] = {
        {'LumiLayer_42-trs-blend', 'opacity', 'number', {true, }, 1, 1, 0, 0.5, {0, }, {0, }, },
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
    animationMode = 0,
    loopStart = 0,
    speedInfo = {1, 0.5, 2, },
}
data.ae_animationInfos = ae_animationInfos

return data
