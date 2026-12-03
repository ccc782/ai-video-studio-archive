---@class ScriptCompShadow: ScriptComponent
---@field color Color [UI(NoAlpha)]
---@field opacity double [UI(Display="Opacity", Range={0, 1}, Slider)]
---@field blurIntensity double [UI(Display="BlurIntensity", Range={0, 1}, Slider)]
---@field scale double [UI(Display="Scale", Range={0.5, 2}, Slider)]
---@field angle double [UI(Display="Angle", Range={0, 360}, Slider)]
---@field distance double [UI(Display="Distance", Range={0, 1}, Slider)]
---@field InputTex Texture
---@field OutputTex Texture
---@field baseSizeFlag int

local exports = exports or {}
local ScriptCompShadow = ScriptCompShadow or {}
ScriptCompShadow.__index = ScriptCompShadow


function ScriptCompShadow.new(construct, ...)
    local self = setmetatable({}, ScriptCompShadow)

    if construct and ScriptCompShadow.constructor then ScriptCompShadow.constructor(self, ...) end
    -- interface parameters to users
    self.color = Amaz.Color(0.0, 0.0, 1.0)
    self.opacity = 1.0
    self.blurIntensity = 0.0
    self.scale = 1.0
    self.angle = 90.0
    self.distance = 0.2

    -- constant parameters
    self.MaxBlurRatio = 0.25
    self.MaxSample = 100.0
    self.MinScale = 0.5
    self.MaxScale = 2.0
    self.MaxDistanceRatio = 0.5
    self.u_inputSize = Amaz.Vector2f(1.0, 1.0)

    -- original size. It is the size without any effect
    self.originalWidth = 720.0
    self.originalHeight = 1280.0
    
    -- input size is NOT padded. It is the input size of current effects.
    -- input size may not equal to original size when multiple effects combined
    self.inputWidth = 720.0
    self.inputHeight = 1280.0

    -- output size is padded
    self.outputWidth = self.inputWidth
    self.outputHeight = self.inputHeight

    -- for LumiManager
    self.InputTex = nil
    self.OutputTex = nil
    self.baseSizeFlag = 0   -- 0: use original size without any effect; else use input size of current effect package

    return self
end


function ScriptCompShadow:constructor()
end


function ScriptCompShadow:onStart(comp)
    self.matAffine = comp.entity:searchEntity("EntityAffine"):getComponent("MeshRenderer").material
    self.matBlurX = comp.entity:searchEntity("EntityBlurX"):getComponent("MeshRenderer").material
    self.matBlurY = comp.entity:searchEntity("EntityBlurY"):getComponent("MeshRenderer").material
    self.camBlurY = comp.entity:searchEntity("CameraBlurY"):getComponent("Camera")
end


local function remap(x, a, b)
    -- rectify x to between [a, b]
    return math.min(math.max(x, a), b)
end


local function getBaseSize(inputWidth, inputHeight, originalWidth, originalHeight, flag)
    -- base SIZE is defined by min of (width, height) if width/height ratio is between [0.5, 2]
    -- otherwise it will be defined by half of max (width, height)
    local width = inputWidth
    local height = inputHeight
    if flag == 0 then
        width = originalWidth
        height = originalHeight
    end

    local r = width / height
    local baseSize = math.min(width, height)
    if r < 0.5 or r > 2.0 then
        baseSize = math.max(width, height) / 2.0
    end
    return baseSize
end


local function getOffset(distance, angle)
    -- offset is computed by distance, angle.
    -- unit of angle is degree.
    local a = math.rad(angle)
    local offsetX = distance * math.cos(a)
    local offsetY = distance * math.sin(a)
    return offsetX, offsetY
end


function ScriptCompShadow:onUpdate(comp, deltaTime)
    -- Keep export aligned with the EditorSDK preview basis; runtime output RT size may be 4K.
    local textureWidth = self.originalWidth
    local textureHeight = self.originalHeight

    -- set LumiManager input and output
    self.matAffine:setTex("u_inputTexture", self.InputTex)
    self.matBlurY:setTex("u_inputTexture", self.InputTex)
    self.camBlurY.renderTexture = self.OutputTex

    -- compute scale for adjust x/y ratio
    local baseSize = getBaseSize(self.inputWidth, self.inputHeight, self.originalWidth, self.originalHeight, self.baseSizeFlag)
    local dxScale = baseSize / textureWidth
    local dyScale = baseSize / textureHeight

    -- define parameters for Affine material
    local s = remap(self.scale, self.MinScale, self.MaxScale)
    local offsetX, offsetY = getOffset(self.distance * self.MaxDistanceRatio, self.angle)
    offsetX = offsetX * self.originalWidth / textureWidth
    offsetY = offsetY * self.originalHeight / textureHeight
    self.matAffine:setFloat("Scale", s)
    self.matAffine:setVec2("Offset", Amaz.Vector2f(offsetX, offsetY))

    -- compute blur parameters
    local radius = self.MaxBlurRatio * self.blurIntensity * s
    local radiusX = radius * dxScale
    local radiusY = radius * dyScale
    local sigmaX = radiusX / 2.0
    local sigmaY = radiusY / 2.0
    local sample = self.MaxSample * math.sqrt(self.blurIntensity)
    sample = math.floor(sample / 2) * 2 + 1
    sample = math.max(sample, 9)
    local dx = 2.0 * radiusX / (sample - 1)
    local dy = 2.0 * radiusY / (sample - 1)

    -- define parameters for BlurX material
    self.matBlurX:setFloat("RadiusX", radiusX)
    self.matBlurX:setFloat("SigmaX", sigmaX)
    self.matBlurX:setFloat("Dx", dx)
    self.matBlurX:setFloat("BlurIntensity", self.blurIntensity)

    -- define parameters for BlurY material
    self.matBlurY:setFloat("RadiusY", radiusY)
    self.matBlurY:setFloat("SigmaY", sigmaY)
    self.matBlurY:setFloat("Dy", dy)
    self.matBlurY:setFloat("Opacity", self.opacity)
    self.matBlurY:setVec3("Color", Amaz.Vector3f(self.color.r, self.color.g, self.color.b))
    self.matBlurY:setFloat("BlurIntensity", self.blurIntensity)
    self.matBlurY:setFloat("Scale", self.scale)
    self.matBlurY:setFloat("Angle", self.angle)
    self.matBlurY:setFloat("Distance", self.distance)
end

function ScriptCompShadow:setEffectAttr(key, value, comp)
    local function _setEffectAttr(_key, _value, _comp)
        if self[_key] ~= nil then
            self[_key] = _value
            if _comp and _comp.properties ~= nil then
                _comp.properties:set(_key, _value)
            end
        end
    end

    if "color" == key then
        _setEffectAttr("color", Amaz.Color(value:get(0), value:get(1), value:get(2)), comp)
    elseif "opacity" == key then
        _setEffectAttr("opacity", value, comp)
    elseif key == "blur_intensity" then
        _setEffectAttr("blurIntensity", value, comp)
    elseif key == "scale" then
        _setEffectAttr("scale", value, comp)
    elseif key == "angle" then
        _setEffectAttr("angle", value, comp)
    elseif key == "distance" then
        _setEffectAttr("distance", value, comp)
    end
end

exports.ScriptCompShadow = ScriptCompShadow
return exports
