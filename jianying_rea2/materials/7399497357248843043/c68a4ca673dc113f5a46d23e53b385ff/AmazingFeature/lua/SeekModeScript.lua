---@class SeekModeScript: ScriptComponent
---@field blurIntensity double [UI(Range={0, 1}, Slider)]
---@field sharpenRadius double [UI(Range={0, 1}, Slider)]
---@field sharpenIntensity double [UI(Range={0, 1}, Slider)]
---@field sharpenThreshold double [UI(Range={0, 1}, Slider)]
---@field lutIntensity double [UI(Range={0, 1}, Slider)]


local exports = exports or {}
local SeekModeScript = SeekModeScript or {}
SeekModeScript.__index = SeekModeScript


function SeekModeScript.new(construct, ...)
    local self = setmetatable({}, SeekModeScript)
    if construct and SeekModeScript.constructor then
        SeekModeScript.constructor(self, ...)
    end

    self.blurIntensity = 0.5
    self.sharpenRadius = 0.12
    self.sharpenIntensity = 0.3
    self.sharpenThreshold = 1.0
    self.lutIntensity = 0.7

    return self
end


local function clamp(val, min, max)
    return math.max(math.min(val, max), min)
end


function SeekModeScript:constructor()
end


function SeekModeScript:onStart(comp)
    self.ScriptCompFastGuidedFilter = comp.entity.scene:findEntityBy("FastGuidedFilter"):getComponent("ScriptComponent")
    self.ScriptComptUsmSharpen = comp.entity.scene:findEntityBy("UsmSharpen"):getComponent("ScriptComponent")
end


function SeekModeScript:onUpdate(comp, detalTime)
    local luaObjFastGuidedFilter = Amaz.ScriptUtils.getLuaObj(self.ScriptCompFastGuidedFilter:getScript())
    local luaObjUsmSharpen = Amaz.ScriptUtils.getLuaObj(self.ScriptComptUsmSharpen:getScript())
    luaObjFastGuidedFilter.epsilonIntensity = 0.8 * self.blurIntensity + 0.2
    luaObjFastGuidedFilter.alpha = 5.0 * self.blurIntensity
    luaObjUsmSharpen.radius = self.sharpenRadius * 50.0
    luaObjUsmSharpen.sharpenIntensity = self.sharpenIntensity * 5.0
    local threshold = clamp(self.sharpenThreshold, 0.0, 0.999)  -- to avoid invalidation of iphone when thres = 1.0
    luaObjUsmSharpen.threshold = -0.2 * (threshold - 1.0)
    luaObjUsmSharpen.lutIntensity = self.lutIntensity

end


function SeekModeScript:onEvent(sys, event)
    if event.type == Amaz.AppEventType.SetEffectIntensity then
        local intensity = tonumber(event.args:get(1))
        if event.args:get(0) == "effects_adjust_blur" then
            self.blurIntensity = intensity
        elseif event.args:get(0) == "effects_adjust_sharpen" then
            self.sharpenIntensity = intensity
        elseif event.args:get(0) == "effects_adjust_size" then
            self.sharpenRadius = intensity
        elseif event.args:get(0) == "effects_adjust_range" then
            self.sharpenThreshold = intensity
        elseif event.args:get(0) == "effects_adjust_filter" then
            self.lutIntensity = intensity
        end
    end
end


exports.SeekModeScript = SeekModeScript
return exports
