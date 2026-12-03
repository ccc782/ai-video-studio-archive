---@class Process: ScriptComponent
---@field InputTex Texture
---@field OutputTex Texture

local exports = exports or {}
local Process = Process or {}
Process.__index = Process

function Process.new(construct, ...)
    local self = setmetatable({}, Process)
    if construct and Process.constructor then
        Process.constructor(self, ...)
    end
    self.InputTex = nil
    self.OutputTex = nil
    self.u_aspect = 1.0
    self.u_roundCornerTL = 0
    self.u_roundCornerTR = 0
    self.u_roundCornerBR = 0
    self.u_roundCornerBL = 0
    return self
end

function Process:constructor()
end

function Process:onStart(comp)
    self.material = comp.entity:searchEntity("Picture"):getComponent("MeshRenderer").material
    self.u_aspect = Amaz.BuiltinObject.getOutputTextureWidth() / Amaz.BuiltinObject.getOutputTextureHeight()
    self.material:setFloat("u_aspect", self.u_aspect)
    self:updateCircleRadius()
    self.out_cam = comp.entity:searchEntity("Camera"):getComponent("Camera")
end

function Process:updateCircleRadius()
    local minDimension = math.min(self.u_aspect, 1.0)
    
    self.u_circleRadiusTL = minDimension * self.u_roundCornerTL
    self.u_circleRadiusTR = minDimension * self.u_roundCornerTR
    self.u_circleRadiusBR = minDimension * self.u_roundCornerBR
    self.u_circleRadiusBL = minDimension * self.u_roundCornerBL
    
    self.material:setFloat("u_circleRadiusTL", self.u_circleRadiusTL)
    self.material:setFloat("u_circleRadiusTR", self.u_circleRadiusTR)
    self.material:setFloat("u_circleRadiusBR", self.u_circleRadiusBR)
    self.material:setFloat("u_circleRadiusBL", self.u_circleRadiusBL)
end

function Process:setEffectAttr(key, value, comp)
    local function _setEffectAttr(_key, _value, _comp)
        if self[_key] ~= nil then
            self[_key] = _value
            if _comp and _comp.properties ~= nil then
                _comp.properties:set(_key, _value)
            end
        end
    end

    if key == "roundCorner" then
        _setEffectAttr("u_roundCornerTL", value:get(0), comp)
        _setEffectAttr("u_roundCornerTR", value:get(1), comp)
        _setEffectAttr("u_roundCornerBL", value:get(2), comp)
        _setEffectAttr("u_roundCornerBR", value:get(3), comp)
    end

end

function Process:onUpdate(comp, delta)
    self.u_aspect = Amaz.BuiltinObject.getOutputTextureWidth() / Amaz.BuiltinObject.getOutputTextureHeight()
    self.material:setFloat("u_aspect", self.u_aspect)
    self:updateCircleRadius()
    -- add lumiManager input/output binding
    self.material:setTex("u_albedo", self.InputTex)
    self.out_cam.renderTexture = self.OutputTex
end

exports.Process = Process
return exports
