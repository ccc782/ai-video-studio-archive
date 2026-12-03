--write by editor  EffectSDK:13.6.0 EngineVersion:13.6.0 EditorBuildTime:Mar_23_2023_00_42_43
--sliderVersion: 20210901  Lua generation date: Mon Jul 24 14:10:15 2023


local exports = exports or {}
local ImageBusinessSlider = ImageBusinessSlider or {}
ImageBusinessSlider.__index = ImageBusinessSlider


function ImageBusinessSlider.new(construct, ...)
    local self = setmetatable({}, ImageBusinessSlider)
    if construct and ImageBusinessSlider.constructor then
        ImageBusinessSlider.constructor(self, ...)
    end
    return self
end


local function remap(x, a, b)
    return x * (b - a) + a
end


function ImageBusinessSlider:onStart(sys)
    -- MultiFeatureAudioGuard
    local audioGuardScene = sys and sys.scene
    if audioGuardScene == nil then return end
    if audioGuardScene:getLaunchMode() == "AUDIO" then
        self.scene = audioGuardScene
        if self.scene == nil then
            return
        end
        -- set entities visible
        local entities = self.scene.entities
        for i = 0, entities:size() - 1 do
            local entity = entities:get(i)
            entity.visible = false
        end
        return
    end
    -- EndMultiFeatureAudioGuard

end


function ImageBusinessSlider:onEvent(sys,event)
    -- MultiFeatureAudioGuard
    if sys.scene:getLaunchMode() == "AUDIO" then return end
    -- EndMultiFeatureAudioGuard

end


exports.ImageBusinessSlider = ImageBusinessSlider
return exports