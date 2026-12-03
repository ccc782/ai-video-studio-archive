--write by editor  EffectSDK:11.6.0 EngineVersion:11.6.0 EditorBuildTime:May__9_2022_21_23_00
--sliderVersion: 20210901  Lua generation date: Thu May 19 20:05:13 2022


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
    self.MixMaterial0 = sys.scene:findEntityBy("Mix"):getComponent("Renderer").material
    self.FilterMaterial1 = sys.scene:findEntityBy("Filter"):getComponent("Renderer").material
    self.Blur2Material2 = sys.scene:findEntityBy("Blur2"):getComponent("Renderer").material
    self.Blur1Material3 = sys.scene:findEntityBy("Blur1"):getComponent("Renderer").material
end


function ImageBusinessSlider:onEvent(sys,event)
    if event.args:get(0) == "effects_adjust_intensity" then
        local intensity = event.args:get(1)
        self.MixMaterial0["u_SrcStrength"] = remap(intensity,1,2)
    end
    if event.args:get(0) == "effects_adjust_filter" then
        local intensity = event.args:get(1)
        self.FilterMaterial1["u_Alpha"] = remap(intensity,0,1)
    end
    if event.args:get(0) == "effects_adjust_range" then
        local intensity = event.args:get(1)
        self.Blur2Material2["blur_size"] = remap(intensity,0.5,2)
        self.Blur1Material3["blur_size"] = remap(intensity,0.5,2)
    end
    if event.args:get(0) == "effects_adjust_color" then
        local intensity = event.args:get(1)
        self.MixMaterial0["u_Index"] = remap(intensity,0,1)
    end
end


exports.ImageBusinessSlider = ImageBusinessSlider
return exports