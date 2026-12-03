local data = {}

local ae_compDurations = {0, 3}
data.ae_compDurations = ae_compDurations

local ae_effectType = 'effect'
data.ae_effectType = ae_effectType

local ae_transitionInputIndex = {
    {'LumiFaceFillSticker_10002-effect0', 'InputTex', 0},
    {'LumiLayer_10002-blend', 'baseTex', 0},
}
data.ae_transitionInputIndex = ae_transitionInputIndex

local ae_durations = {
    ['LumiFaceFillSticker_10002-effect0'] = {
        ['nodeDuration'] = {{0, 3}, },
        ['texDuration'] = {
            ['InputTex'] = {{0, 3}, },
            ['maskImageTex'] = {{0, 3}, },
        },
    },
    ['LumiFill_10002-effect1'] = {
        ['nodeDuration'] = {{0, 3}, },
        ['texDuration'] = {
            ['InputTex'] = {{0, 3}, },
        },
    },
    ['LumiGaussianBlur_10002-effect2'] = {
        ['nodeDuration'] = {{0, 3}, },
        ['texDuration'] = {
            ['InputTex'] = {{0, 3}, },
        },
    },
    ['LumiLayer_10002-blend'] = {
        ['nodeDuration'] = {{0, 3}, },
        ['texDuration'] = {
            ['InputTex'] = {{0, 3}, },
            ['baseTex'] = {{0, 3}, },
        },
    },
    ['LumiHeadSegment_101-effect0'] = {
        ['nodeDuration'] = {{0, 3}, },
        ['texDuration'] = {
            ['InputTex'] = {{0, 3}, },
        },
    },
}
data.ae_durations = ae_durations

local ae_attribute = {
    ['LumiFaceFillSticker_10002-effect0'] = {
        ['faceMode'] = 0,
        ['faceDetectInterval'] = 24,
        ['size'] = 1.07,
        ['AEDesignSize'] = Amaz.Vector2f(720, 720),
    },
    ['LumiFill_10002-effect1'] = {
        ['color'] = Amaz.Color(1, 0, 0, 1),
        ['opacity'] = 1,
        ['alpha'] = 0.45,
        ['reverse'] = false,
        ['blendMode'] = 0,
        ['AEDesignSize'] = Amaz.Vector2f(720, 720),
    },
    ['LumiGaussianBlur_10002-effect2'] = {
        ['blurIntensity'] = 30,
        ['quality'] = 0.5,
        ['spaceDither'] = 0,
        ['horizontalStrength'] = 1,
        ['verticalStrength'] = 1,
        ['blurDirection'] = 0,
        ['borderType'] = 0,
        ['blurAlpha'] = true,
        ['inverseGammaCorrection'] = true,
        ['AEDesignSize'] = Amaz.Vector2f(720, 720),
    },
    ['LumiLayer_10002-blend'] = {
        ['hasBlend'] = true,
        ['hasMatte'] = false,
        ['hasTransform'] = false,
        ['layerType'] = 'Precomp',
        ['blendMode'] = 2,
    },
    ['LumiHeadSegment_101-effect0'] = {
        ['maskThreshold'] = 0.25,
        ['maskSmooth'] = 0.00999999977648,
        ['maskFeather'] = 0.10000000149012,
        ['outputType'] = 0,
        ['smoothingFactor'] = 0.20000000298023,
        ['compMode'] = true,
        ['scale'] = 1,
        ['offsetX'] = 0,
        ['offsetY'] = 0,
        ['compScaleX'] = 1.35,
        ['compScaleY'] = 1.35,
        ['compOffsetX'] = 0,
        ['compOffsetY'] = 0,
        ['AEDesignSize'] = Amaz.Vector2f(720, 720),
    },
}
data.ae_attribute = ae_attribute

local ae_sliderInfos = {
    ['effects_adjust_size'] = {
        {'LumiFaceFillSticker_10002-effect0', 'size', 'number', {true, }, 1, 2, 0, 1, {0, }, {0, }, },
    },
    ['effects_adjust_intensity'] = {
        {'LumiFill_10002-effect1', 'alpha', 'number', {true, }, 1, 2, 0, 1, {0, }, {0, }, },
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
