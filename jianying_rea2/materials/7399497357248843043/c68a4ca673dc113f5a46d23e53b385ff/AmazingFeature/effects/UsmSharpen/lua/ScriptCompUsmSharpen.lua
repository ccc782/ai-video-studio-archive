---@class ScriptCompUsmSharpen: ScriptComponent
---@field radius double [UI(Range={0, 50}, Slider)]
---@field sharpenIntensity double [UI(Range={0, 5}, Slider)]
---@field threshold double [UI(Range={0, 0.2}, Slider)]
---@field lutIntensity double [UI(Range={0, 1}, Slider)]
---@field InputTex Texture
---@field OutputTex Texture


local exports = exports or {}
local ScriptCompUsmSharpen = ScriptCompUsmSharpen or {}
ScriptCompUsmSharpen.__index = ScriptCompUsmSharpen


function ScriptCompUsmSharpen.new(construct, ...)
    local self = setmetatable({}, ScriptCompUsmSharpen)

    if construct and ScriptCompUsmSharpen.constructor then ScriptCompUsmSharpen.constructor(self, ...) end
    -- interface parameters to users
    self.radius = 6.0
    self.sharpenIntensity = 3.5
    self.threshold = 0.0
    self.lutIntensity = 0.7

    -- constant parameters
    self.SigmaScale = 2.5   -- for computing gaussian blur sigma, which is `radius / SigmaScale`
    self.MinSample = 9.0
    self.MaxSample = 30.0

    -- Lua input and output textures
    self.InputTex = nil
    self.OutputTex = nil

    return self
end


local function clamp(val, min, max)
    -- rectify val between [min, max]
    return math.min(math.max(val, min), max)
end


function ScriptCompUsmSharpen:constructor()
end


function ScriptCompUsmSharpen:onStart(comp)
    self.matGaussianBlurX = comp.entity:searchEntity("EntityGaussianBlurX"):getComponent("MeshRenderer").material
    self.matGaussianBlurY = comp.entity:searchEntity("EntityGaussianBlurY"):getComponent("MeshRenderer").material
    self.camGaussianBlurY = comp.entity:searchEntity("CameraGaussianBlurY"):getComponent("Camera")
end


function ScriptCompUsmSharpen:onUpdate(comp, deltaTime)
    -- set Lua input and output
    self.matGaussianBlurX:setTex("u_inputTexture", self.InputTex)
    self.camGaussianBlurY.renderTexture = self.OutputTex

    -- compute gaussian blur parameters
    local textureWidth = Amaz.BuiltinObject.getOutputTextureWidth()
    local textureHeight = Amaz.BuiltinObject.getOutputTextureHeight()
    local radiusX = self.radius / textureWidth
    local radiusY = self.radius / textureHeight
    local sigmaX = radiusX / self.SigmaScale
    local sigmaY = radiusY / self.SigmaScale
    local sample = math.ceil(self.radius) * 2.0 + 1.0
    sample = clamp(sample, self.MinSample, self.MaxSample)
    local dx = 2.0 * radiusX / (sample - 1.0)
    local dy = 2.0 * radiusY / (sample - 1.0)

    -- set parameters for GaussianBlurX material
    self.matGaussianBlurX:setFloat("RadiusX", radiusX)
    self.matGaussianBlurX:setFloat("SigmaX", sigmaX)
    self.matGaussianBlurX:setFloat("Dx", dx)

    -- set parameters for GaussianBlurY material. Sharpen is also implemented in this pass
    self.matGaussianBlurY:setFloat("RadiusY", radiusY)
    self.matGaussianBlurY:setFloat("SigmaY", sigmaY)
    self.matGaussianBlurY:setFloat("Dy", dy)
    self.matGaussianBlurY:setFloat("SharpenIntensity", self.sharpenIntensity)
    self.matGaussianBlurY:setFloat("Threshold", self.threshold)
    self.matGaussianBlurY:setFloat("LutIntensity", self.lutIntensity)
end


exports.ScriptCompUsmSharpen = ScriptCompUsmSharpen
return exports
