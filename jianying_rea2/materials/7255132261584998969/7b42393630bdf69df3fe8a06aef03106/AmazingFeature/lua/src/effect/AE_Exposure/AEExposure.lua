local Class = require("common/Class")


---@class AEExposure
---@field input Texture2D
---@field output RenderTexture
---@field intensity number
---@field offset number
---@field gamma number
local AEExposure = Class:extend()


---@param scene Scene
---@param pipeline string
function AEExposure:constructor (scene, pipeline)
    local root = scene:findEntityBy(pipeline)
    self.shader = root:searchEntity("ExposureLighten"):getComponent("MeshRenderer").material
    self.camera = root:searchEntity("Camera_ExposureLighten"):getComponent("Camera")
end

function AEExposure:layout (rw, rh, vw, vh)
end

function AEExposure:update ()
end


AEExposure.getters.input = function (self)
    return self.shader:getTex("u_InputTex")
end
AEExposure.setters.input = function (self, v)
    self.shader:setTex("u_InputTex", v)
end


AEExposure.getters.output = function (self)
    return self.camera.renderTexture
end
AEExposure.setters.output = function (self, v)
    Amaz.LOGD(self.camera.entity.name, ""..v.depth)
    self.camera.renderTexture = v
end


AEExposure.getters.intensity = function (self)
    return self.shader:getFloat("u_Intensity")
end
AEExposure.setters.intensity = function (self, v)
    self.shader:setFloat("u_Intensity", v)
end


AEExposure.getters.offset = function (self)
    return self.shader:getFloat("u_Offset")
end

AEExposure.setters.offset = function (self, v)
    self.shader:setFloat("u_Offset", v)
end


AEExposure.getters.gamma = function (self)
    return self.blend:getFloat("u_GrayscaleCorrect")
end
AEExposure.setters.gamma = function (self, v)
    self.blend:setFloat("u_GrayscaleCorrect", v)
end


return AEExposure