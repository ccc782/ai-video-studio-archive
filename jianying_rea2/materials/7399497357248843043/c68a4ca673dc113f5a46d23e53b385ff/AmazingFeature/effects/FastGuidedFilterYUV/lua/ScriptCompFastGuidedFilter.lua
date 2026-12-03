---@class ScriptCompFastGuidedFilter: ScriptComponent
---@field radiusIntensity double [UI(Range={0, 1}, Slider)]
---@field epsilonIntensity double [UI(Range={0, 1}, Slider)]
---@field scale double [UI(Range={0.1, 1}, Slider)]
---@field alpha double [UI(Range={0, 1}, Slider)]
---@field InputTex Texture
---@field OutputTex Texture


local exports = exports or {}
local ScriptCompFastGuidedFilter = ScriptCompFastGuidedFilter or {}
ScriptCompFastGuidedFilter.__index = ScriptCompFastGuidedFilter


function ScriptCompFastGuidedFilter.new(construct, ...)
    local self = setmetatable({}, ScriptCompFastGuidedFilter)

    if construct and ScriptCompFastGuidedFilter.constructor then ScriptCompFastGuidedFilter.constructor(self, ...) end
    -- interface parameters to users
    self.radiusIntensity = 0.865
    self.epsilonIntensity = 0.2
    self.scale = 0.5
    self.alpha = 1.0    -- the weight for mixing filtered result with original input

    -- constant parameters
    self.MaxRadius = 0.02
    self.MaxEpsilon = 0.1
    self.MinSample = 9.0
    self.MaxSample = 20.0  -- decrease this value to increase performance, while the blur quality may be decreased

    -- Lua input and output texture
    self.InputTex = nil
    self.OutputTex = nil

    return self
end


local function clamp(val, min, max)
    -- rectify val between [min, max]
    return math.min(math.max(val, min), max)
end


function ScriptCompFastGuidedFilter:constructor()
end


function ScriptCompFastGuidedFilter:onStart(comp)
    self.texYuvUp = comp.entity:searchEntity("CameraRgb2Yuv"):getComponent("Camera").renderTexture
    self.texYuv = comp.entity:searchEntity("CameraDownSample"):getComponent("Camera").renderTexture
    self.texTempDown = comp.entity:searchEntity("CameraMeanX"):getComponent("Camera").renderTexture    -- this is a temp texture
    self.texMean = comp.entity:searchEntity("CameraMeanY"):getComponent("Camera").renderTexture
    self.texCorr = comp.entity:searchEntity("CameraCorrY"):getComponent("Camera").renderTexture
    self.texVar = comp.entity:searchEntity("CameraVar"):getComponent("Camera").renderTexture
    self.texA = comp.entity:searchEntity("CameraA"):getComponent("Camera").renderTexture
    self.texB = comp.entity:searchEntity("CameraB"):getComponent("Camera").renderTexture
    self.texAUp = comp.entity:searchEntity("CameraUpSampleA"):getComponent("Camera").renderTexture
    self.texBUp = comp.entity:searchEntity("CameraUpSampleB"):getComponent("Camera").renderTexture

    self.matRgb2Yuv = comp.entity:searchEntity("EntityRgb2Yuv"):getComponent("MeshRenderer").material
    self.matMeanX = comp.entity:searchEntity("EntityMeanX"):getComponent("MeshRenderer").material
    self.matMeanY = comp.entity:searchEntity("EntityMeanY"):getComponent("MeshRenderer").material
    self.matCorrX = comp.entity:searchEntity("EntityCorrX"):getComponent("MeshRenderer").material
    self.matCorrY = comp.entity:searchEntity("EntityCorrY"):getComponent("MeshRenderer").material
    self.matA = comp.entity:searchEntity("EntityA"):getComponent("MeshRenderer").material
    self.matAX = comp.entity:searchEntity("EntityAX"):getComponent("MeshRenderer").material
    self.matAY = comp.entity:searchEntity("EntityAY"):getComponent("MeshRenderer").material
    self.matBX = comp.entity:searchEntity("EntityBX"):getComponent("MeshRenderer").material
    self.matBY = comp.entity:searchEntity("EntityBY"):getComponent("MeshRenderer").material
    self.matLinearFilter = comp.entity:searchEntity("EntityLinearFilter"):getComponent("MeshRenderer").material

    self.camLinearFilter = comp.entity:searchEntity("CameraLinearFilter"):getComponent("Camera")
end


local function getBaseSize(width, height)
    -- base SIZE is defined by min of (width, height) if width/height ratio is between [0.5, 2]
    -- otherwise it will be defined by half of max (width, height)
    local r = width / height
    local baseSize = math.min(width, height)
    if r < 0.5 or r > 2.0 then
        baseSize = math.max(width, height) / 2.0
    end
    return baseSize
end


function ScriptCompFastGuidedFilter:onUpdate(comp, deltaTime)
    local textureWidth = Amaz.BuiltinObject.getOutputTextureWidth()
    local textureHeight = Amaz.BuiltinObject.getOutputTextureHeight()

    -- set Lua input and output
    self.matRgb2Yuv:setTex("u_inputTexture", self.InputTex)
    self.camLinearFilter.renderTexture = self.OutputTex

    -- compute scale for adjust x/y ratio
    local baseSize = getBaseSize(textureWidth, textureHeight)
    local dxScale = baseSize / textureWidth
    local dyScale = baseSize / textureHeight

    -- compute blur parameters
    local radius = self.MaxRadius * self.radiusIntensity
    local radiusX = radius * dxScale
    local radiusY = radius * dyScale
    local sample = self.MaxSample * math.sqrt(self.radiusIntensity)
    sample = math.floor(sample / 2.0) * 2.0 + 1.0
    sample = math.max(sample, self.MinSample)
    local dx = 2.0 * radiusX / (sample - 1.0)
    local dy = 2.0 * radiusY / (sample - 1.0)
    
    -- resize rt size for box filter
    self.texYuvUp.pecentX = 1
    self.texYuvUp.pecentY = 1
    self.texYuv.pecentX = self.scale
    self.texYuv.pecentY = self.scale
    self.texTempDown.pecentX = self.scale
    self.texTempDown.pecentY = self.scale
    self.texMean.pecentX = self.scale
    self.texMean.pecentY = self.scale
    self.texCorr.pecentX = self.scale
    self.texCorr.pecentY = self.scale
    self.texVar.pecentX = self.scale
    self.texVar.pecentY = self.scale
    self.texA.pecentX = self.scale
    self.texA.pecentY = self.scale
    self.texB.pecentX = self.scale
    self.texB.pecentY = self.scale
    self.texAUp.pecentX = 1
    self.texAUp.pecentY = 1
    self.texBUp.pecentX = 1
    self.texBUp.pecentY = 1

    -- set parameters for materials
    self.matMeanX:setFloat("RadiusX", radiusX)
    self.matMeanX:setFloat("Dx", dx)
    self.matMeanX:setInt("Exponent", 1)
    self.matMeanY:setFloat("RadiusY", radiusY)
    self.matMeanY:setFloat("Dy", dy)

    self.matCorrX:setFloat("RadiusX", radiusX)
    self.matCorrX:setFloat("Dx", dx)
    self.matCorrX:setInt("Exponent", 2)
    self.matCorrY:setFloat("RadiusY", radiusY)
    self.matCorrY:setFloat("Dy", dy)

    local epsilon = self.epsilonIntensity * self.MaxEpsilon
    self.matA:setFloat("Epsilon", epsilon * epsilon)
    self.matAX:setFloat("RadiusX", radiusX)
    self.matAX:setFloat("Dx", dx)
    self.matAX:setInt("Exponent", 1)
    self.matAY:setFloat("RadiusY", radiusY)
    self.matAY:setFloat("Dy", dy)

    self.matBX:setFloat("RadiusX", radiusX)
    self.matBX:setFloat("Dx", dx)
    self.matBX:setInt("Exponent", 1)
    self.matBY:setFloat("RadiusY", radiusY)
    self.matBY:setFloat("Dy", dy)

    local alpha = clamp(self.alpha, 0.0, 1.0)
    self.matLinearFilter:setFloat("Alpha", self.alpha)
end


exports.ScriptCompFastGuidedFilter = ScriptCompFastGuidedFilter
return exports
