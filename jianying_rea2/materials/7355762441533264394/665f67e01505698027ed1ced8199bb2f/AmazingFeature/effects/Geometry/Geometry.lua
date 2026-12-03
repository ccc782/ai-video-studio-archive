local exports = exports or {}
local Geometry = Geometry or {}
Geometry.__index = Geometry
---@class Geometry : ScriptComponent
---@field rotation number
---@field rotationAxis number
---@field InputTex Texture
---@field OutputTex Texture

function Geometry.new()
    local self = {}
    setmetatable(self, Geometry)

    self.rotation = 0
    self.rotationAxis = 0
    self.InputTex = nil
    self.OutputTex = nil
    return self
end

function Geometry:onStart(comp)
    self.first = true
    self.cam_geometry = comp.entity:searchEntity('Camera_Geometry'):getComponent("Camera")
    self.geometryMat = comp.entity:searchEntity('Geometry_Renderer'):getComponent("MeshRenderer").material
end

function Geometry:onUpdate(comp, detalTime)
    if self.first == nil then
        return
    end
    self.geometryMat:setTex('u_inputTex', self.InputTex)
    self.cam_geometry.renderTexture = self.OutputTex
    self.geometryMat:setFloat('u_rotation', self.rotation/180*math.pi)
    local rotationAxis = self.rotationAxis
    rotationAxis = math.abs(rotationAxis%90)<0.01 and rotationAxis-0.01 or rotationAxis
    self.geometryMat:setFloat('u_rotationAxis', rotationAxis/180*math.pi)
end

exports.Geometry = Geometry
return exports
